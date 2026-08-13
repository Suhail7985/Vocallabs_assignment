'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useSignOut, useUserData, useAuthenticationStatus } from '@nhost/react';
import { useEffect, type ReactNode } from 'react';
import clsx from 'clsx';
import { useOrg } from '@/lib/org-context';
import { StatusBadge } from '@/components/ui/status-badge';
import { Button } from '@/components/ui/button';

const nav = [
  { href: '/dashboard', label: 'Dashboard' },
  { href: '/workflows', label: 'Workflows' },
  { href: '/runs', label: 'Runs' },
  { href: '/settings', label: 'Settings' },
];

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { isAuthenticated, isLoading } = useAuthenticationStatus();
  const user = useUserData();
  const { signOut } = useSignOut();
  const { memberships, currentOrg, setCurrentOrgId, role, loading } = useOrg();

  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      router.replace('/login');
    }
  }, [isAuthenticated, isLoading, router]);

  if (isLoading || !isAuthenticated) {
    return (
      <div className="min-h-screen grid place-items-center text-slate-600">
        Authenticating…
      </div>
    );
  }

  const usage = currentOrg?.organization.usage_this_month;
  const quotaLimit = usage?.quota_limit ?? currentOrg?.organization.quota_limit ?? 0;
  const quotaUsed = usage?.quota_used ?? currentOrg?.organization.quota_used ?? 0;
  const quotaPct = quotaLimit > 0 ? Math.min(100, (quotaUsed / quotaLimit) * 100) : 0;
  const exhausted = quotaUsed >= quotaLimit && quotaLimit > 0;

  return (
    <div className="min-h-screen app-shell">
      <header className="border-b border-slate-200/80 bg-white/80 backdrop-blur sticky top-0 z-40">
        <div className="mx-auto max-w-7xl px-4 py-3 flex items-center gap-4 justify-between">
          <div className="flex items-center gap-6">
            <Link href="/dashboard" className="font-display text-xl tracking-tight text-teal-900">
              Vocallabs<span className="text-teal-600">Flow</span>
            </Link>
            <label className="hidden sm:flex items-center gap-2 text-sm text-slate-600">
              <span>Org</span>
              <select
                className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-slate-900"
                value={currentOrg?.org_id || ''}
                onChange={(e) => setCurrentOrgId(e.target.value)}
                disabled={loading || memberships.length === 0}
              >
                {memberships.map((m) => (
                  <option key={m.id} value={m.org_id}>
                    {m.organization.name}
                  </option>
                ))}
              </select>
              {role && <StatusBadge status={role} />}
            </label>
          </div>
          <div className="flex items-center gap-3">
            <div className="hidden md:block w-44">
              <div className="flex justify-between text-xs text-slate-600 mb-1">
                <span>Usage</span>
                <span>
                  {quotaUsed} / {quotaLimit}
                </span>
              </div>
              <div className="h-2 rounded-full bg-slate-200 overflow-hidden">
                <div
                  className={clsx(
                    'h-full transition-all duration-500',
                    exhausted ? 'bg-rose-500' : 'bg-teal-600'
                  )}
                  style={{ width: `${quotaPct}%` }}
                />
              </div>
              {exhausted && (
                <p className="text-[11px] text-rose-600 mt-1">Quota exhausted</p>
              )}
            </div>
            <span className="hidden sm:inline text-sm text-slate-600 truncate max-w-[140px]">
              {user?.email}
            </span>
            <Button
              variant="secondary"
              size="sm"
              onClick={async () => {
                await signOut();
                router.push('/login');
              }}
            >
              Logout
            </Button>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-7xl px-4 py-6 grid grid-cols-1 md:grid-cols-[200px_1fr] gap-6">
        <aside className="md:sticky md:top-20 h-fit">
          <nav className="flex md:flex-col gap-1 overflow-x-auto">
            {nav.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className={clsx(
                  'rounded-lg px-3 py-2 text-sm font-medium transition',
                  pathname.startsWith(item.href)
                    ? 'bg-teal-50 text-teal-900'
                    : 'text-slate-600 hover:bg-slate-100'
                )}
              >
                {item.label}
              </Link>
            ))}
          </nav>
          <div className="mt-4 sm:hidden">
            <label className="flex flex-col gap-1 text-sm text-slate-600">
              Organization
              <select
                className="rounded-lg border border-slate-300 bg-white px-2 py-1.5"
                value={currentOrg?.org_id || ''}
                onChange={(e) => setCurrentOrgId(e.target.value)}
              >
                {memberships.map((m) => (
                  <option key={m.id} value={m.org_id}>
                    {m.organization.name} ({m.role})
                  </option>
                ))}
              </select>
            </label>
          </div>
        </aside>
        <main className="min-w-0">{children}</main>
      </div>
    </div>
  );
}
