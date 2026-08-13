'use client';

import Link from 'next/link';
import { useQuery } from '@apollo/client';
import { AppShell } from '@/components/app-shell';
import { useOrg } from '@/lib/org-context';
import { GET_WORKFLOWS, GET_RUNS } from '@/graphql/queries';
import { StatusBadge } from '@/components/ui/status-badge';
import { Button } from '@/components/ui/button';
import { canRun } from '@/lib/types';

export default function DashboardPage() {
  const { currentOrg, role } = useOrg();
  const orgId = currentOrg?.org_id;

  const { data: wfData, loading: wfLoading } = useQuery(GET_WORKFLOWS, {
    variables: { orgId },
    skip: !orgId,
  });
  const { data: runData } = useQuery(GET_RUNS, {
    variables: { orgId },
    skip: !orgId,
  });

  const workflows = wfData?.workflows ?? [];
  const runs = runData?.workflow_runs ?? [];
  const paused = runs.filter((r: { status: string }) => r.status === 'paused').length;
  const usage = currentOrg?.organization.usage_this_month;
  const quotaUsed = usage?.quota_used ?? currentOrg?.organization.quota_used ?? 0;
  const quotaLimit = usage?.quota_limit ?? currentOrg?.organization.quota_limit ?? 0;

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="font-display text-2xl font-semibold text-slate-900">
              Dashboard
            </h1>
            <p className="text-sm text-slate-600 mt-1">
              {currentOrg?.organization.name || 'Select an organization'} · role{' '}
              {role || '—'}
            </p>
          </div>
          {canRun(role) && (
            <Link href="/workflows/new">
              <Button>Create Workflow</Button>
            </Link>
          )}
        </div>

        <div className="grid sm:grid-cols-3 gap-4">
          <div className="panel p-4">
            <p className="text-xs uppercase tracking-wide text-slate-500">Workflows</p>
            <p className="mt-2 text-3xl font-display font-semibold">{workflows.length}</p>
          </div>
          <div className="panel p-4">
            <p className="text-xs uppercase tracking-wide text-slate-500">Paused runs</p>
            <p className="mt-2 text-3xl font-display font-semibold">{paused}</p>
          </div>
          <div className="panel p-4">
            <p className="text-xs uppercase tracking-wide text-slate-500">Monthly usage</p>
            <p className="mt-2 text-3xl font-display font-semibold">
              {quotaUsed}
              <span className="text-lg text-slate-500"> / {quotaLimit}</span>
            </p>
          </div>
        </div>

        <section className="panel p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-display font-semibold text-lg">Recent workflows</h2>
            <Link href="/workflows" className="text-sm text-teal-700 hover:underline">
              View all
            </Link>
          </div>
          {wfLoading ? (
            <p className="text-sm text-slate-500">Loading…</p>
          ) : workflows.length === 0 ? (
            <p className="text-sm text-slate-500">
              No workflows yet. Create one to start the demo scenario.
            </p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {workflows.slice(0, 5).map(
                (wf: {
                  id: string;
                  name: string;
                  status: string;
                  workflow_runs: Array<{ status: string }>;
                }) => (
                  <li key={wf.id} className="py-3 flex items-center justify-between gap-3">
                    <div>
                      <Link
                        href={`/workflows/${wf.id}`}
                        className="font-medium text-slate-900 hover:text-teal-800"
                      >
                        {wf.name}
                      </Link>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Last run:{' '}
                        {wf.workflow_runs[0]?.status ? (
                          <StatusBadge status={wf.workflow_runs[0].status} />
                        ) : (
                          'none'
                        )}
                      </p>
                    </div>
                    <StatusBadge status={wf.status} />
                  </li>
                )
              )}
            </ul>
          )}
        </section>
      </div>
    </AppShell>
  );
}
