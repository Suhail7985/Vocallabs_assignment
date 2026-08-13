'use client';

import Link from 'next/link';
import { useQuery } from '@apollo/client';
import { AppShell } from '@/components/app-shell';
import { useOrg } from '@/lib/org-context';
import { GET_WORKFLOWS } from '@/graphql/queries';
import { StatusBadge } from '@/components/ui/status-badge';
import { Button } from '@/components/ui/button';
import { canRun, STEP_TYPE_LABELS, type StepType } from '@/lib/types';

export default function WorkflowsPage() {
  const { currentOrg, role } = useOrg();
  const orgId = currentOrg?.org_id;
  const { data, loading, error } = useQuery(GET_WORKFLOWS, {
    variables: { orgId },
    skip: !orgId,
  });

  const workflows = data?.workflows ?? [];

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-2xl font-semibold">Workflows</h1>
            <p className="text-sm text-slate-600 mt-1">
              Organization-scoped workflows filtered by Hasura permissions.
            </p>
          </div>
          {canRun(role) && (
            <Link href="/workflows/new">
              <Button>Create Workflow</Button>
            </Link>
          )}
        </div>

        {loading && <p className="text-sm text-slate-500">Loading workflows…</p>}
        {error && (
          <p className="text-sm text-rose-700">
            Failed to load workflows. {error.message}
          </p>
        )}

        {!loading && workflows.length === 0 && (
          <div className="panel p-8 text-center text-slate-600">
            No workflows visible for this organization.
          </div>
        )}

        <div className="grid gap-4">
          {workflows.map(
            (wf: {
              id: string;
              name: string;
              description: string;
              status: string;
              workflow_steps: Array<{ type: StepType }>;
              workflow_runs: Array<{ status: string }>;
            }) => (
              <Link
                key={wf.id}
                href={`/workflows/${wf.id}`}
                className="panel p-5 hover:border-teal-300 transition block"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="font-display font-semibold text-lg">{wf.name}</h2>
                    <p className="text-sm text-slate-600 mt-1">{wf.description || '—'}</p>
                    <p className="text-xs text-slate-500 mt-3">
                      {wf.workflow_steps
                        .map((s) => STEP_TYPE_LABELS[s.type] || s.type)
                        .join(' → ') || 'No steps'}
                    </p>
                  </div>
                  <div className="flex flex-col items-end gap-2">
                    <StatusBadge status={wf.status} />
                    {wf.workflow_runs[0] && (
                      <StatusBadge status={wf.workflow_runs[0].status} />
                    )}
                  </div>
                </div>
              </Link>
            )
          )}
        </div>
      </div>
    </AppShell>
  );
}
