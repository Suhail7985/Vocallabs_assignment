import clsx from 'clsx';

const styles: Record<string, string> = {
  pending: 'bg-slate-100 text-slate-700',
  running: 'bg-sky-100 text-sky-800',
  paused: 'bg-amber-100 text-amber-900',
  completed: 'bg-emerald-100 text-emerald-800',
  failed: 'bg-rose-100 text-rose-800',
  cancelled: 'bg-slate-200 text-slate-600',
  skipped: 'bg-slate-100 text-slate-500',
  draft: 'bg-slate-100 text-slate-700',
  active: 'bg-teal-100 text-teal-800',
  archived: 'bg-slate-200 text-slate-600',
  owner: 'bg-teal-100 text-teal-900',
  editor: 'bg-sky-100 text-sky-900',
  viewer: 'bg-slate-100 text-slate-700',
};

export function StatusBadge({ status }: { status: string }) {
  return (
    <span
      className={clsx(
        'inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium uppercase tracking-wide',
        styles[status] || 'bg-slate-100 text-slate-700'
      )}
    >
      {status}
    </span>
  );
}
