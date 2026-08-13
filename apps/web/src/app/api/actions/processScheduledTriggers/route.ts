import {
  AppError,
  createExecutorFromEnv,
  HasuraAdminClient,
} from '@vocallabs/workflow-engine';
import { NextRequest, NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const maxDuration = 120;

/**
 * Scheduled trigger processor.
 * Intended to be called by a Hasura Scheduled Event / cron (every minute).
 * Finds enabled scheduled triggers whose cron/interval is due and starts runs.
 *
 * Trigger config example:
 * { "every_minutes": 5 }  or  { "cron": "0 * * * *" } (simple minute/hour support)
 */
export async function POST(req: NextRequest) {
  try {
    // Optional shared secret so only Hasura/cron can call this
    const expected = process.env.NHOST_WEBHOOK_SECRET || process.env.CRON_SECRET;
    if (expected) {
      const got =
        req.headers.get('x-webhook-secret') ||
        req.headers.get('x-cron-secret') ||
        req.nextUrl.searchParams.get('secret');
      if (got !== expected) {
        return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
      }
    }

    const endpoint =
      process.env.HASURA_GRAPHQL_ENDPOINT ||
      process.env.NEXT_PUBLIC_NHOST_GRAPHQL_URL ||
      '';
    const adminSecret = process.env.HASURA_GRAPHQL_ADMIN_SECRET || '';
    const client = new HasuraAdminClient({ endpoint, adminSecret });
    const executor = createExecutorFromEnv();

    const data = await client.request<{
      workflow_triggers: Array<{
        id: string;
        workflow_id: string;
        config: Record<string, unknown>;
        workflow: { id: string; org_id: string; status: string; name: string };
      }>;
    }>(
      `query ScheduledTriggers {
        workflow_triggers(
          where: { type: { _eq: "scheduled" }, enabled: { _eq: true } }
        ) {
          id
          workflow_id
          config
          workflow { id org_id status name }
        }
      }`
    );

    const now = new Date();
    const started: Array<{ trigger_id: string; run_id: string }> = [];

    for (const trigger of data.workflow_triggers) {
      if (trigger.workflow.status !== 'active') continue;
      if (!isDue(trigger.config, now)) continue;

      // idempotency window: skip if a scheduled run started in the last interval
      const recent = await client.request<{
        workflow_runs_aggregate: { aggregate: { count: number } };
      }>(
        `query RecentScheduled($workflowId: uuid!, $since: timestamptz!) {
          workflow_runs_aggregate(
            where: {
              workflow_id: { _eq: $workflowId }
              trigger_type: { _eq: "scheduled" }
              created_at: { _gte: $since }
            }
          ) { aggregate { count } }
        }`,
        {
          workflowId: trigger.workflow_id,
          since: new Date(now.getTime() - minutesMs(trigger.config)).toISOString(),
        }
      );

      if ((recent.workflow_runs_aggregate.aggregate?.count || 0) > 0) {
        continue;
      }

      const result = await executor.startRun({
        workflow: trigger.workflow,
        triggerType: 'scheduled',
        createdBy: null,
        input: {
          text: String(trigger.config.input_text || 'Scheduled trigger content'),
          trigger_id: trigger.id,
        },
      });
      started.push({ trigger_id: trigger.id, run_id: result.run_id });
    }

    return NextResponse.json({ ok: true, started });
  } catch (error) {
    if (error instanceof AppError) {
      return NextResponse.json(
        { message: error.message, extensions: { code: error.code } },
        { status: error.statusCode }
      );
    }
    console.error('processScheduledTriggers failed', error);
    return NextResponse.json({ message: 'Internal server error' }, { status: 500 });
  }
}

function minutesMs(config: Record<string, unknown>): number {
  const every = Number(config.every_minutes || 5);
  return Math.max(1, every) * 60_000;
}

function isDue(config: Record<string, unknown>, now: Date): boolean {
  const every = Number(config.every_minutes || 0);
  if (every > 0) {
    // due every N minutes on the clock
    return now.getUTCMinutes() % every === 0;
  }

  const cron = String(config.cron || '').trim();
  if (!cron) return false;
  // Minimal cron: "m h * * *" — minute and hour only
  const parts = cron.split(/\s+/);
  if (parts.length < 2) return false;
  const [m, h] = parts;
  const minuteOk = m === '*' || Number(m) === now.getUTCMinutes();
  const hourOk = h === '*' || Number(h) === now.getUTCHours();
  return minuteOk && hourOk;
}
