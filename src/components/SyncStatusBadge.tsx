import { getSyncStatus } from '@/lib/format';

interface SyncStatusBadgeProps {
  lastSyncedAt: string | null | undefined;
  compact?: boolean;
}

const TONE_STYLES = {
  green: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  yellow: 'bg-amber-50 text-amber-800 border-amber-200',
  red: 'bg-red-50 text-red-800 border-red-200',
  neutral: 'bg-neutral-100 text-neutral-600 border-neutral-200',
} as const;

const DOT_STYLES = {
  green: 'bg-emerald-500',
  yellow: 'bg-amber-500',
  red: 'bg-red-500',
  neutral: 'bg-neutral-400',
} as const;

export function SyncStatusBadge({ lastSyncedAt, compact = false }: SyncStatusBadgeProps) {
  const status = getSyncStatus(lastSyncedAt);

  return (
    <span
      title={status.detail}
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ${TONE_STYLES[status.tone]}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${DOT_STYLES[status.tone]}`} aria-hidden="true" />
      <span>{compact && status.tone === 'green' ? '≤24h' : status.label}</span>
    </span>
  );
}
