import Link from 'next/link';
import {
  ShieldCheck,
  CheckCircle2,
  XCircle,
  AlertCircle,
  Clock,
  Calendar,
  Ruler,
  Gauge,
  Image as ImageIcon,
  ExternalLink,
  Sparkles,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { isSupabaseConfigured } from '@/lib/supabase/config';
import { extractProofUrls } from '@/lib/ai-verifier';
import {
  formatDateShort,
  formatDateTimeShort,
  formatDistance,
  formatPace,
  formatSecondsToHMS,
} from '@/lib/format';
import { VerificationBadge } from '@/components/VerificationBadge';
import { SubmitButton } from '@/components/SubmitButton';
import type { ActivityCache } from '@/types/database';

export const dynamic = 'force-dynamic';

interface VerifyPageProps {
  searchParams: Promise<{
    success?: string;
    error?: string;
  }>;
}

interface PendingEntry extends ActivityCache {
  athleteName: string;
  athleteEmail: string | null;
  athleteCity: string | null;
}

export default async function AdminVerifyPage({ searchParams }: VerifyPageProps) {
  const params = await searchParams;
  const successMessage = params.success ?? null;
  const errorMessage = params.error ?? null;
  const configured = isSupabaseConfigured();

  let signedIn = false;
  let pendingEntries: PendingEntry[] = [];
  let loadError: string | null = null;

  if (configured) {
    const supabase = await createClient();
    if (supabase) {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      signedIn = Boolean(user);

      if (signedIn) {
        const admin = createAdminClient();
        if (!admin) {
          loadError = 'SUPABASE_SERVICE_ROLE_KEY is missing in .env.local.';
        } else {
          const { data: rows, error: rowsErr } = await admin
            .from('activity_cache')
            .select('*')
            .eq('verification_status', 'pending')
            .order('created_at', { ascending: false });

          if (rowsErr) {
            loadError = rowsErr.message.includes('verification_status')
              ? 'The verification_status column does not exist yet. Run supabase/migrations/20261226_activity_verification.sql in your Supabase SQL Editor.'
              : rowsErr.message;
          } else {
            const athleteIds = Array.from(
              new Set((rows ?? []).map((r) => r.athlete_id as string))
            );
            const athleteMap = new Map<
              string,
              { full_name: string; email: string | null; city: string | null }
            >();

            if (athleteIds.length > 0) {
              const { data: athletes } = await admin
                .from('athletes')
                .select('id, full_name, email, city')
                .in('id', athleteIds);

              for (const a of athletes ?? []) {
                athleteMap.set(a.id, {
                  full_name: a.full_name ?? 'Runner',
                  email: a.email ?? null,
                  city: a.city ?? null,
                });
              }
            }

            pendingEntries = ((rows ?? []) as ActivityCache[]).map((row) => {
              const info = athleteMap.get(row.athlete_id);
              return {
                ...row,
                athleteName: info?.full_name ?? 'Runner',
                athleteEmail: info?.email ?? null,
                athleteCity: info?.city ?? null,
              };
            });
          }
        }
      }
    }
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="mb-1 inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-accent">
            <ShieldCheck className="h-4 w-4" />
            Admin Verification
          </div>
          <h1 className="font-display text-3xl font-bold tracking-tight text-ink">
            Verify Pending Runs
          </h1>
          <p className="mt-1 text-sm text-ink-secondary">
            Review manual activity submissions and proof screenshots before counting them toward official leaderboards.
          </p>
        </div>

        <span className="inline-flex w-fit items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800 tabular-nums">
          <Clock className="h-3.5 w-3.5" />
          {pendingEntries.length} Pending
        </span>
      </div>

      {successMessage && (
        <div
          role="status"
          className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
        >
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
          <span>{successMessage}</span>
        </div>
      )}

      {(errorMessage || loadError) && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
          <span>{errorMessage ?? loadError}</span>
        </div>
      )}

      {!configured ? (
        <div className="card-surface p-8 text-center text-sm text-ink-muted">
          Connect Supabase in <code className="font-mono">.env.local</code> to review pending activities.
        </div>
      ) : !signedIn ? (
        <div className="card-surface flex flex-wrap items-center justify-between gap-4 p-6">
          <div>
            <h2 className="font-display text-lg font-bold text-ink">Sign in required</h2>
            <p className="mt-1 text-sm text-ink-secondary">
              Sign in with your ClubStride account to review and approve pending manual runs.
            </p>
          </div>
          <a href="/login" className="btn-primary px-5 py-2.5 text-sm">
            Sign in
          </a>
        </div>
      ) : pendingEntries.length === 0 ? (
        <div className="card-surface p-10 text-center space-y-2">
          <CheckCircle2 className="mx-auto h-8 w-8 text-emerald-600" />
          <h2 className="font-display text-lg font-bold text-ink">All caught up!</h2>
          <p className="text-sm text-ink-muted">
            There are no pending manual runs waiting for verification right now.
          </p>
          <div className="pt-2">
            <Link href="/leaderboards" className="btn-secondary inline-flex px-4 py-2 text-xs font-semibold">
              View Leaderboards
            </Link>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {pendingEntries.map((entry) => {
            const pace = formatPace(Number(entry.distance_km), Number(entry.moving_seconds));
            return (
              <article key={entry.id} className="card-surface overflow-hidden">
                <div className="p-5 sm:p-6 space-y-4">
                  {/* Top row */}
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="font-display text-lg font-bold text-ink">
                          {entry.athleteName}
                        </h2>
                        <VerificationBadge status="pending" />
                      </div>
                      <p className="text-xs text-ink-muted">
                        {[entry.athleteCity, entry.athleteEmail].filter(Boolean).join(' · ') ||
                          'Manual entry'}
                      </p>
                    </div>

                    <div className="flex flex-col items-start gap-1 text-xs font-medium text-ink-secondary sm:items-end">
                      <span className="inline-flex items-center gap-1.5">
                        <Calendar className="h-3.5 w-3.5 text-ink-muted" />
                        <span>Run date: {formatDateShort(entry.activity_date)}</span>
                      </span>
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-normal text-ink-muted">
                        <Clock className="h-3 w-3" />
                        <span>Uploaded: {formatDateTimeShort(entry.created_at)}</span>
                      </span>
                    </div>
                  </div>

                  {/* Run title & stats grid */}
                  <div className="grid grid-cols-2 gap-3 rounded-xl bg-canvas p-3.5 sm:grid-cols-4">
                    <div>
                      <div className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                        <Ruler className="h-3 w-3" />
                        Distance
                      </div>
                      <div className="mt-1 font-display text-lg font-bold text-ink tabular-nums">
                        {formatDistance(entry.distance_km, 2)} km
                      </div>
                    </div>

                    <div>
                      <div className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                        <Clock className="h-3 w-3" />
                        Duration
                      </div>
                      <div className="mt-1 font-display text-lg font-bold text-ink tabular-nums">
                        {formatSecondsToHMS(entry.moving_seconds)}
                      </div>
                    </div>

                    <div>
                      <div className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                        <Gauge className="h-3 w-3" />
                        Pace
                      </div>
                      <div className="mt-1 font-display text-lg font-bold text-ink tabular-nums">
                        {pace}
                      </div>
                    </div>

                    <div>
                      <div className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                        Elevation
                      </div>
                      <div className="mt-1 font-display text-lg font-bold text-ink tabular-nums">
                        {entry.elevation_gain_m} m
                      </div>
                    </div>
                  </div>

                  {/* Proof Link, Proof Screenshot & AI Verification Note */}
                  {(() => {
                    const { externalProofLink, screenshotUrl, cleanNotes } = extractProofUrls(entry);

                    return (
                      <div className="space-y-3">
                        {entry.verification_note && (
                          <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50/80 px-3.5 py-2.5 text-xs text-amber-950">
                            <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                            <div>
                              <span className="font-semibold">AI Verification Note: </span>
                              <span>{entry.verification_note}</span>
                            </div>
                          </div>
                        )}

                        {cleanNotes && (
                          <p className="text-sm text-ink-secondary">{cleanNotes}</p>
                        )}

                        <div className="flex flex-wrap items-center gap-2.5">
                          {externalProofLink && (
                            <a
                              href={externalProofLink}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="btn-primary inline-flex min-h-[40px] items-center gap-2 px-4 py-2 text-xs font-semibold"
                            >
                              <ExternalLink className="h-3.5 w-3.5" />
                              Open Proof Link
                            </a>
                          )}
                          {screenshotUrl && (
                            <>
                              <a
                                href={screenshotUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="btn-secondary inline-flex min-h-[40px] items-center gap-2 px-4 py-2 text-xs font-semibold"
                              >
                                <ImageIcon className="h-3.5 w-3.5" />
                                Open Proof Screenshot
                              </a>
                              <form action="/api/activities/auto-verify" method="POST">
                                <input type="hidden" name="activityId" value={entry.id} />
                                <SubmitButton
                                  pendingText="Checking..."
                                  className="btn-secondary inline-flex min-h-[40px] items-center gap-1.5 px-3.5 py-2 text-xs font-semibold cursor-pointer touch-manipulation disabled:opacity-60"
                                >
                                  <Sparkles className="h-3.5 w-3.5 text-accent" />
                                  Re-run AI Check
                                </SubmitButton>
                              </form>
                            </>
                          )}
                        </div>

                        {screenshotUrl ? (
                          <a
                            href={screenshotUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="block overflow-hidden rounded-xl border border-border bg-surface-muted"
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={screenshotUrl}
                              alt={`Proof screenshot for ${entry.athleteName}'s run`}
                              className="max-h-72 w-full object-contain"
                            />
                          </a>
                        ) : !externalProofLink ? (
                          <p className="rounded-lg border border-dashed border-border-strong bg-canvas px-3 py-2 text-xs text-ink-muted">
                            No proof link or screenshot attached.
                          </p>
                        ) : null}
                      </div>
                    );
                  })()}

                  {/* One-tap Approve / Reject Actions */}
                  <div className="grid grid-cols-2 gap-3 pt-1">
                    <form action="/api/admin/verify" method="POST">
                      <input type="hidden" name="activityId" value={entry.id} />
                      <input type="hidden" name="action" value="reject" />
                      <SubmitButton
                        pendingText="Rejecting..."
                        className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-[10px] border border-red-200 bg-red-50 px-4 py-2 text-sm font-semibold text-red-800 transition-colors hover:bg-red-100 cursor-pointer touch-manipulation disabled:opacity-60"
                      >
                        <XCircle className="h-4 w-4" />
                        Reject
                      </SubmitButton>
                    </form>

                    <form action="/api/admin/verify" method="POST">
                      <input type="hidden" name="activityId" value={entry.id} />
                      <input type="hidden" name="action" value="approve" />
                      <SubmitButton
                        pendingText="Approving..."
                        className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-[10px] bg-emerald-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-emerald-700 cursor-pointer touch-manipulation disabled:opacity-60"
                      >
                        <CheckCircle2 className="h-4 w-4" />
                        Approve
                      </SubmitButton>
                    </form>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
