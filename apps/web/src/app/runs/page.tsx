'use client';

import Link from 'next/link';
import { useQuery } from '@apollo/client';
import { AppShell } from '@/components/app-shell';
import { useOrg } from '@/lib/org-context';
import { GET_RUNS } from '@/graphql/queries';
import { StatusBadge } from '@/components/ui/status-badge';

export default function RunsPage() {
  const { currentOrg } = useOrg();
  const orgId = currentOrg?.org_id;
  const { data, loading, error } = useQuery(GET_RUNS, {
    variables: { orgId },
    skip: !orgId,
    pollInterval: 5000,
  });

  const runs = data?.workflow_runs ?? [];

  return (
    <AppShell>
      <div className="space-y-6">
        <div>
          <h1 className="font-display text-2xl font-semibold">Runs</h1>
          <p className="text-sm text-slate-600 mt-1">
            Execution history for the current organization.
          </p>
        </div>

        {loading && <p className="text-sm text-slate-500">Loading runs…</p>}
        {error && (
          <p className="text-sm text-rose-700">Failed to load runs: {error.message}</p>
        )}

        <div className="panel overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left text-slate-500">
              <tr>
                <th className="px-4 py-3 font-medium">Workflow</th>
                <th className="px-4 py-3 font-medium">Trigger</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Started</th>
              </tr>
            </thead>
            <tbody>
              {runs.map(
                (run: {
                  id: string;
                  status: string;
                  trigger_type: string;
                  started_at: string | null;
                  created_at: string;
                  workflow: { id: string; name: string };
                }) => (
                  <tr key={run.id} className="border-t border-slate-100">
                    <td className="px-4 py-3">
                      <Link
                        href={`/runs/${run.id}`}
                        className="font-medium text-teal-800 hover:underline"
                      >
                        {run.workflow?.name || 'Workflow'}
                      </Link>
                    </td>
                    <td className="px-4 py-3 text-slate-600">{run.trigger_type}</td>
                    <td className="px-4 py-3">
                      <StatusBadge status={run.status} />
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      {new Date(run.started_at || run.created_at).toLocaleString()}
                    </td>
                  </tr>
                )
              )}
              {!loading && runs.length === 0 && (
                <tr>
                  <td colSpan={4} className="px-4 py-8 text-center text-slate-500">
                    No runs yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </AppShell>
  );
}
