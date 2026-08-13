'use client';

import { AppShell } from '@/components/app-shell';
import { useOrg } from '@/lib/org-context';
import { StatusBadge } from '@/components/ui/status-badge';
import { canManageMembers } from '@/lib/types';

export default function SettingsPage() {
  const { currentOrg, memberships, role } = useOrg();
  const usage = currentOrg?.organization.usage_this_month;

  return (
    <AppShell>
      <div className="space-y-6 max-w-3xl">
        <div>
          <h1 className="font-display text-2xl font-semibold">Settings</h1>
          <p className="text-sm text-slate-600 mt-1">
            Organization context and membership (UI only — security is enforced
            server-side).
          </p>
        </div>

        <section className="panel p-5 space-y-3">
          <h2 className="font-display font-semibold">Current organization</h2>
          <p className="text-sm">
            <span className="text-slate-500">Name:</span>{' '}
            {currentOrg?.organization.name || '—'}
          </p>
          <p className="text-sm">
            <span className="text-slate-500">Slug:</span>{' '}
            {currentOrg?.organization.slug || '—'}
          </p>
          <p className="text-sm flex items-center gap-2">
            <span className="text-slate-500">Your role:</span>
            {role ? <StatusBadge status={role} /> : '—'}
          </p>
          <p className="text-sm">
            <span className="text-slate-500">Quota:</span>{' '}
            {usage?.quota_used ?? currentOrg?.organization.quota_used ?? 0} /{' '}
            {usage?.quota_limit ?? currentOrg?.organization.quota_limit ?? 0}{' '}
            runs this period
          </p>
          <p className="text-xs text-slate-500">
            Quota unit = one workflow execution reservation. Retries and approval
            resumes do not double-count.
          </p>
        </section>

        <section className="panel p-5">
          <h2 className="font-display font-semibold mb-3">Your memberships</h2>
          <ul className="space-y-2">
            {memberships.map((m) => (
              <li
                key={m.id}
                className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2"
              >
                <span className="text-sm">{m.organization.name}</span>
                <StatusBadge status={m.role} />
              </li>
            ))}
          </ul>
          {!canManageMembers(role) && (
            <p className="text-xs text-slate-500 mt-3">
              Only owners can manage organization membership.
            </p>
          )}
        </section>
      </div>
    </AppShell>
  );
}
