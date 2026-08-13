'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState } from 'react';
import { useQuery, useSubscription } from '@apollo/client';
import clsx from 'clsx';
import { AppShell } from '@/components/app-shell';
import { useOrg } from '@/lib/org-context';
import { GET_RUN } from '@/graphql/queries';
import {
  WORKFLOW_RUN_PROGRESS,
  WORKFLOW_RUN_STATUS,
} from '@/graphql/subscriptions';
import { approveStepApi } from '@/lib/actions-client';
import { StatusBadge } from '@/components/ui/status-badge';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/toast';
import { STEP_TYPE_LABELS, canApprove, type StepType } from '@/lib/types';

export default function RunDetailPage() {
  const params = useParams<{ id: string }>();
  const runId = params.id;
  const { role, refresh } = useOrg();
  const { push } = useToast();
  const [approving, setApproving] = useState(false);

  const { data, loading, refetch } = useQuery(GET_RUN, {
    variables: { id: runId },
  });

  const { data: subSteps } = useSubscription(WORKFLOW_RUN_PROGRESS, {
    variables: { runId },
  });

  const { data: subRun } = useSubscription(WORKFLOW_RUN_STATUS, {
    variables: { runId },
  });


  const run = data?.workflow_runs_by_pk;
  const liveStatus = subRun?.workflow_runs_by_pk?.status || run?.status;
  const stepRuns =
    subSteps?.step_runs ||
    run?.step_runs ||
    [];

  const pausedStep = stepRuns.find(
    (s: { status: string; workflow_step?: { type: string } }) =>
      s.status === 'paused' && s.workflow_step?.type === 'approval_gate'
  );

  if (loading) {
    return (
      <AppShell>
        <p className="text-sm text-slate-500">Loading run…</p>
      </AppShell>
    );
  }

  if (!run) {
    return (
      <AppShell>
        <div className="panel p-6">
          <h1 className="font-display text-xl font-semibold">Run not found</h1>
          <p className="text-sm text-slate-600 mt-2">
            No data returned — cross-organization access is denied by Hasura
            permissions.
          </p>
          <Link href="/runs" className="text-teal-700 text-sm mt-4 inline-block">
            Back to runs
          </Link>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-xs uppercase tracking-wide text-slate-500">
              Live run
            </p>
            <h1 className="font-display text-2xl font-semibold">
              {run.workflow?.name || 'Workflow run'}
            </h1>
            <p className="text-sm text-slate-600 mt-1">
              Trigger: {run.trigger_type} ·{' '}
              <Link
                href={`/workflows/${run.workflow_id}`}
                className="text-teal-700 hover:underline"
              >
                Open workflow
              </Link>
            </p>
            <div className="mt-3">
              <StatusBadge status={liveStatus || 'pending'} />
              {liveStatus === 'paused' && (
                <span className="ml-2 text-sm font-medium text-amber-800 animate-pulse-soft">
                  PAUSED — AWAITING APPROVAL
                </span>
              )}
            </div>
          </div>
        </div>

        {pausedStep && canApprove(role) && (
          <div className="panel p-5 border-amber-200 bg-amber-50/70">
            <h2 className="font-display font-semibold text-amber-950">
              ⚠ Awaiting Approval
            </h2>
            <p className="text-sm text-amber-900 mt-2">
              Step: {pausedStep.workflow_step?.name || 'Human Approval'}
            </p>
            <p className="text-sm text-amber-900 mt-1">
              Requested action:{' '}
              {String(
                (pausedStep.output as { message?: string } | null)?.message ||
                  'Approve to continue execution.'
              )}
            </p>
            <Button
              className="mt-4"
              disabled={approving}
              onClick={async () => {
                setApproving(true);
                try {
                  await approveStepApi(pausedStep.id);
                  push('Approval granted — resuming', 'success');
                  refresh();
                  await refetch();
                } catch (error) {
                  push(
                    error instanceof Error
                      ? error.message
                      : 'Approval failed',
                    'error'
                  );
                } finally {
                  setApproving(false);
                }
              }}
            >
              {approving ? 'Approving…' : 'Approve'}
            </Button>
          </div>
        )}

        {pausedStep && !canApprove(role) && (
          <div className="panel p-5 border-amber-200 bg-amber-50/50">
            <p className="text-sm text-amber-900">
              This run is paused awaiting approval. Your role ({role}) cannot
              approve.
            </p>
          </div>
        )}

        {run.error && (
          <div className="panel p-4 border-rose-200 bg-rose-50 text-rose-900 text-sm">
            {run.error}
          </div>
        )}

        <section className="panel p-5">
          <h2 className="font-display font-semibold text-lg mb-4">
            Step progress
          </h2>
          <ol className="space-y-3">
            {[...stepRuns]
              .sort(
                (
                  a: { workflow_step?: { position?: number } },
                  b: { workflow_step?: { position?: number } }
                ) =>
                  (a.workflow_step?.position ?? 0) -
                  (b.workflow_step?.position ?? 0)
              )
              .map(
                (step: {
                  id: string;
                  status: string;
                  attempt_count: number;
                  error: string | null;
                  output: unknown;
                  approved_by: string | null;
                  workflow_step?: {
                    name: string;
                    type: StepType;
                    position: number;
                  };
                }) => (
                  <li
                    key={step.id}
                    className={clsx(
                      'rounded-xl border px-4 py-3 transition',
                      step.status === 'running' && 'border-sky-300 bg-sky-50/60',
                      step.status === 'paused' && 'border-amber-300 bg-amber-50/70',
                      step.status === 'completed' && 'border-emerald-200 bg-white',
                      step.status === 'failed' && 'border-rose-300 bg-rose-50/60',
                      step.status === 'pending' && 'border-slate-200 bg-white/70',
                      step.status === 'skipped' && 'border-slate-200 bg-slate-50'
                    )}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="font-medium">
                          {statusIcon(step.status)} Step{' '}
                          {(step.workflow_step?.position ?? 0) + 1} —{' '}
                          {step.workflow_step?.name || 'Step'}
                        </p>
                        <p className="text-xs text-slate-500 mt-0.5">
                          {STEP_TYPE_LABELS[
                            step.workflow_step?.type as StepType
                          ] || step.workflow_step?.type}
                          {step.attempt_count > 1
                            ? ` · attempts ${step.attempt_count}`
                            : ''}
                          {step.approved_by ? ' · approved' : ''}
                        </p>
                      </div>
                      <StatusBadge status={step.status} />
                    </div>
                    {step.error && (
                      <p className="text-xs text-rose-700 mt-2">{step.error}</p>
                    )}
                    {step.status === 'completed' && step.output != null && (
                      <pre className="mt-2 max-h-40 overflow-auto rounded-lg bg-slate-900 text-slate-100 text-[11px] p-3">
                        {JSON.stringify(step.output, null, 2)}
                      </pre>
                    )}
                  </li>
                )
              )}
          </ol>
        </section>
      </div>
    </AppShell>
  );
}

function statusIcon(status: string): string {
  switch (status) {
    case 'completed':
      return '✓';
    case 'running':
      return '▶';
    case 'paused':
      return '⏸';
    case 'failed':
      return '✕';
    case 'skipped':
      return '↷';
    default:
      return '○';
  }
}
