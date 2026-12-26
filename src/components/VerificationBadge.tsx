import { CheckCircle2, Clock, XCircle } from 'lucide-react';
import type { VerificationStatus } from '@/types/database';

interface VerificationBadgeProps {
  status: VerificationStatus;
  compact?: boolean;
}

export function VerificationBadge({ status, compact = false }: VerificationBadgeProps) {
  if (status === 'verified') {
    return (
      <span
        title="Verified activity — counted toward official leaderboards"
        className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-800 whitespace-nowrap"
      >
        <CheckCircle2 className="h-3 w-3 text-emerald-600" />
        <span>{compact ? 'Verified' : 'Verified'}</span>
      </span>
    );
  }

  if (status === 'rejected') {
    return (
      <span
        title="Rejected activity — excluded from official leaderboards"
        className="inline-flex items-center gap-1 rounded-full border border-red-200 bg-red-50 px-2 py-0.5 text-[11px] font-semibold text-red-800 whitespace-nowrap"
      >
        <XCircle className="h-3 w-3 text-red-600" />
        <span>Rejected</span>
      </span>
    );
  }

  return (
    <span
      title="Pending admin verification"
      className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800 whitespace-nowrap"
    >
      <Clock className="h-3 w-3 text-amber-600" />
      <span>Pending</span>
    </span>
  );
}
