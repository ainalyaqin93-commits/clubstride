import { AlertTriangle } from 'lucide-react';
import Link from 'next/link';

export function SetupBanner() {
  return (
    <div
      role="status"
      className="border-b border-amber-200 bg-amber-50/90 text-amber-950"
    >
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-xs sm:px-6 sm:text-sm">
        <div className="flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
          <p>
            <span className="font-semibold">Supabase not connected yet.</span>{' '}
            Add <code className="rounded bg-amber-100 px-1 py-0.5 font-mono text-[11px]">NEXT_PUBLIC_SUPABASE_URL</code>,{' '}
            <code className="rounded bg-amber-100 px-1 py-0.5 font-mono text-[11px]">NEXT_PUBLIC_SUPABASE_ANON_KEY</code>, and{' '}
            <code className="rounded bg-amber-100 px-1 py-0.5 font-mono text-[11px]">SUPABASE_SERVICE_ROLE_KEY</code> to{' '}
            <code className="rounded bg-amber-100 px-1 py-0.5 font-mono text-[11px]">.env.local</code>, then run{' '}
            <code className="rounded bg-amber-100 px-1 py-0.5 font-mono text-[11px]">supabase/schema.sql</code>.
          </p>
        </div>
        <Link
          href="/settings"
          className="font-medium text-amber-900 underline underline-offset-2 hover:text-amber-700"
        >
          View setup checklist
        </Link>
      </div>
    </div>
  );
}
