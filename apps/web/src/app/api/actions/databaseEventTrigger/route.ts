import {
  AppError,
  createExecutorFromEnv,
} from '@vocallabs/workflow-engine';
import { NextRequest, NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const maxDuration = 120;

/**
 * Database-event trigger handler (Hasura Event Trigger webhook).
 * Watches inserts on public.db_write_results (or any configured table)
 * and starts workflows that have an enabled database_event trigger
 * for the same organization.
 *
 * Trigger config example:
 * {
 *   "table": "db_write_results",
 *   "ops": ["INSERT"]
 * }
 */
export async function POST(req: NextRequest) {
  try {
    const expected = process.env.NHOST_WEBHOOK_SECRET;
    if (expected) {
      const got = req.headers.get('x-webhook-secret');
      if (got !== expected) {
        return NextResponse.json({ message: 'Unauthorized event' }, { status: 401 });
      }
    }

    const body = (await req.json()) as {
      event?: {
        op?: string;
        data?: { new?: Record<string, unknown> };
      };
      table?: { name?: string; schema?: string };
    };

    const tableName = body.table?.name;
    const op = body.event?.op || 'INSERT';
    const row = body.event?.data?.new;
    if (!tableName || !row) {
      return NextResponse.json({ message: 'Invalid event payload' }, { status: 400 });
    }

    const orgId = typeof row.org_id === 'string' ? row.org_id : null;
    if (!orgId) {
      return NextResponse.json({
        ok: true,
        skipped: true,
        reason: 'no org_id on row',
      });
    }

    const endpoint =
      process.env.HASURA_GRAPHQL_ENDPOINT ||
      process.env.NEXT_PUBLIC_NHOST_GRAPHQL_URL ||
      '';
    const adminSecret = process.env.HASURA_GRAPHQL_ADMIN_SECRET || '';

    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-hasura-admin-secret': adminSecret,
      },
      body: JSON.stringify({
        query: `
          query DbEventTriggers($orgId: uuid!) {
            workflow_triggers(
              where: {
                type: { _eq: "database_event" }
                enabled: { _eq: true }
                workflow: { org_id: { _eq: $orgId }, status: { _eq: "active" } }
              }
            ) {
              id
              config
              workflow { id org_id status name }
            }
          }
        `,
        variables: { orgId },
      }),
    });
    const json = (await res.json()) as {
      data?: {
        workflow_triggers: Array<{
          id: string;
          config: Record<string, unknown>;
          workflow: {
            id: string;
            org_id: string;
            status: string;
            name: string;
          };
        }>;
      };
      errors?: unknown;
    };

    if (!json.data) {
      throw new AppError('Failed to load database_event triggers', 'DB_EVENT_LOOKUP');
    }

    const executor = createExecutorFromEnv();
    const started: string[] = [];

    for (const trigger of json.data.workflow_triggers) {
      const cfgTable = String(trigger.config.table || 'db_write_results');
      const ops = (trigger.config.ops as string[] | undefined) || ['INSERT'];
      if (cfgTable !== tableName) continue;
      if (!ops.includes(op) && !ops.includes(op.toUpperCase())) continue;

      const result = await executor.startRun({
        workflow: trigger.workflow,
        triggerType: 'database_event',
        createdBy: null,
        input: {
          text: `Database event on ${tableName}`,
          event: { table: tableName, op, row },
        },
      });
      started.push(result.run_id);
    }

    return NextResponse.json({ ok: true, started });
  } catch (error) {
    if (error instanceof AppError) {
      return NextResponse.json(
        { message: error.message, extensions: { code: error.code } },
        { status: error.statusCode }
      );
    }
    console.error('databaseEventTrigger failed', error);
    return NextResponse.json({ message: 'Internal server error' }, { status: 500 });
  }
}
