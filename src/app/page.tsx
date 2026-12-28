import Image from 'next/image';
import Link from 'next/link';
import {
  PlusCircle,
  UploadCloud,
  RefreshCw,
  Trophy,
  Users,
  ArrowRight,
  Activity,
  Clock,
  CheckCircle2,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import { isSupabaseConfigured } from '@/lib/supabase/config';
import { SyncStatusBadge } from '@/components/SyncStatusBadge';
import { formatDistance, formatHours } from '@/lib/format';
import type { ClubLeaderboardRow, IndividualLeaderboardRow } from '@/types/database';

export const dynamic = 'force-dynamic';

interface HomePageProps {
  searchParams: Promise<{
    account_deleted?: string;
  }>;
}

export default async function HomePage({ searchParams }: HomePageProps) {
  const params = await searchParams;
  const accountDeleted = params.account_deleted === '1';
  const configured = isSupabaseConfigured();
  let topAthletes: IndividualLeaderboardRow[] = [];
  let topClubs: ClubLeaderboardRow[] = [];
  let totalAthletes = 0;
  let totalClubs = 0;
  let monthlyDistance = 0;
  let monthlyRuns = 0;

  if (configured) {
    const supabase = await createClient();
    if (supabase) {
      const [indRes, clubRes, athleteCountRes, clubCountRes] = await Promise.all([
        supabase.from('leaderboard_individual_monthly').select('*').limit(5),
        supabase.from('leaderboard_clubs_monthly').select('*').limit(5),
        supabase.from('athletes').select('*', { count: 'exact', head: true }),
        supabase
          .from('clubs')
          .select('*', { count: 'exact', head: true })
          .eq('status', 'approved'),
      ]);

      topAthletes = (indRes.data ?? []) as IndividualLeaderboardRow[];
      topClubs = (clubRes.data ?? []) as ClubLeaderboardRow[];
      totalAthletes = athleteCountRes.count ?? topAthletes.length;
      totalClubs = clubCountRes.count ?? topClubs.length;
      monthlyDistance = topAthletes.reduce((s, r) => s + Number(r.total_distance_km ?? 0), 0);
      monthlyRuns = topAthletes.reduce((s, r) => s + Number(r.run_count ?? 0), 0);
    }
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 space-y-10">
      {accountDeleted && (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900"
        >
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
          <span>Your account and all associated data have been permanently deleted.</span>
        </div>
      )}

      {/* Editorial Hero */}
      <section className="relative overflow-hidden rounded-2xl border border-border bg-ink text-white">
        <div className="relative min-h-[420px] sm:min-h-[380px] w-full">
          <Image
            src="/images/hero-runners.jpg"
            alt="Runners striding together at golden hour"
            fill
            priority
            className="object-cover object-center opacity-70"
            sizes="(max-width: 1152px) 100vw, 1152px"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/40 to-black/20" />
          <div className="absolute inset-0 flex flex-col justify-end p-6 sm:p-10">
            <div className="max-w-2xl space-y-3">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-amber-300">
                ClubStride Running Club Dashboard
              </p>
              <h1 className="font-display text-4xl font-extrabold tracking-tight sm:text-5xl">
                Run Together. Rank Further.
              </h1>
              <p className="text-sm leading-relaxed text-neutral-200 sm:text-base">
                Free-tier club leaderboards built on Supabase — no Strava API limits. Log runs manually, drop .fit or .gpx watch files, or sync via Intervals.icu.
              </p>
              <div className="flex flex-wrap items-center gap-3 pt-2">
                <Link
                  href="/log"
                  className="btn-primary inline-flex items-center gap-2 px-5 py-2.5 text-sm"
                >
                  <PlusCircle className="h-4 w-4" />
                  Log a Run
                </Link>
                <Link
                  href="/leaderboards"
                  className="inline-flex items-center gap-2 rounded-[10px] border border-white/30 bg-white/10 px-5 py-2.5 text-sm font-semibold text-white backdrop-blur-sm transition-colors hover:bg-white/20"
                >
                  <Trophy className="h-4 w-4" />
                  View Leaderboards
                </Link>
                <Link
                  href="/clubs"
                  className="inline-flex items-center gap-2 rounded-[10px] border border-white/30 bg-white/10 px-5 py-2.5 text-sm font-semibold text-white backdrop-blur-sm transition-colors hover:bg-white/20"
                >
                  <Users className="h-4 w-4" />
                  View Clubs
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* KPI Strip */}
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="card-surface p-5">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-ink-muted">
            <span>Athletes</span>
            <Activity className="h-4 w-4 text-accent" />
          </div>
          <div className="mt-2 font-display text-3xl font-bold text-ink tabular-nums">
            {configured ? totalAthletes : '—'}
          </div>
          <p className="mt-1 text-xs text-ink-muted">Linked via Supabase Auth</p>
        </div>

        <div className="card-surface p-5">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-ink-muted">
            <span>Approved Clubs</span>
            <Users className="h-4 w-4 text-accent" />
          </div>
          <div className="mt-2 font-display text-3xl font-bold text-ink tabular-nums">
            {configured ? totalClubs : '—'}
          </div>
          <p className="mt-1 text-xs text-ink-muted">Max 3 clubs per athlete</p>
        </div>

        <div className="card-surface p-5">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-ink-muted">
            <span>Top 5 Monthly km</span>
            <Trophy className="h-4 w-4 text-accent" />
          </div>
          <div className="mt-2 font-display text-3xl font-bold text-ink tabular-nums">
            {configured ? `${formatDistance(monthlyDistance, 1)}` : '—'}
          </div>
          <p className="mt-1 text-xs text-ink-muted">Current month aggregate</p>
        </div>

        <div className="card-surface p-5">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-ink-muted">
            <span>Top 5 Monthly Runs</span>
            <Clock className="h-4 w-4 text-accent" />
          </div>
          <div className="mt-2 font-display text-3xl font-bold text-ink tabular-nums">
            {configured ? monthlyRuns : '—'}
          </div>
          <p className="mt-1 text-xs text-ink-muted">Verified activity logs</p>
        </div>
      </section>

      {/* Hybrid Activity Logging Options */}
      <section className="space-y-4">
        <div className="flex items-end justify-between">
          <div>
            <h2 className="font-display text-xl font-bold tracking-tight text-ink">
              Hybrid Activity Sync
            </h2>
            <p className="text-sm text-ink-secondary">
              Zero Strava rate limits — pick whichever logging workflow fits your run.
            </p>
          </div>
        </div>

        <div className="grid gap-4 md:grid-cols-3">
          <Link
            href="/log"
            className="card-surface group p-5 transition-colors hover:border-ink/30"
          >
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-accent-soft text-accent">
              <PlusCircle className="h-5 w-5" />
            </span>
            <h3 className="mt-4 font-display text-base font-bold text-ink group-hover:text-accent transition-colors">
              Quick Manual Entry
            </h3>
            <p className="mt-1 text-sm text-ink-secondary">
              Enter distance, HH:MM:SS moving time, elevation gain, date, and optional proof screenshot in seconds.
            </p>
          </Link>

          <Link
            href="/log"
            className="card-surface group p-5 transition-colors hover:border-ink/30"
          >
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-surface-muted text-ink">
              <UploadCloud className="h-5 w-5" />
            </span>
            <h3 className="mt-4 font-display text-base font-bold text-ink group-hover:text-accent transition-colors">
              Batch .fit / .gpx Upload
            </h3>
            <p className="mt-1 text-sm text-ink-secondary">
              Drag and drop watch exports to auto-extract distance, moving time, and elevation gain into monthly stats.
            </p>
          </Link>

          <Link
            href="/settings"
            className="card-surface group p-5 transition-colors hover:border-ink/30"
          >
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-surface-muted text-ink">
              <RefreshCw className="h-5 w-5" />
            </span>
            <h3 className="mt-4 font-display text-base font-bold text-ink group-hover:text-accent transition-colors">
              Intervals.icu Sync
            </h3>
            <p className="mt-1 text-sm text-ink-secondary">
              Connect Garmin, COROS, Polar, or Suunto via your Athlete ID and API Key with a manual Sync Now button.
            </p>
          </Link>
        </div>
      </section>

      {/* Live Leaderboard Previews */}
      <section className="grid gap-6 lg:grid-cols-2">
        {/* Individual Preview */}
        <div className="card-surface overflow-hidden">
          <div className="flex items-center justify-between border-b border-border px-5 py-4">
            <h2 className="font-display text-base font-bold text-ink">
              Top Athletes · This Month
            </h2>
            <Link
              href="/leaderboards"
              className="inline-flex items-center gap-1 text-xs font-semibold text-accent hover:text-accent-hover"
            >
              Full board
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-surface-muted/60 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                <tr>
                  <th className="px-4 py-2.5 w-12">#</th>
                  <th className="px-4 py-2.5">Athlete</th>
                  <th className="px-4 py-2.5 text-right">Distance</th>
                  <th className="px-4 py-2.5 text-right">Sync</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {topAthletes.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-5 py-8 text-center text-xs text-ink-muted">
                      {configured
                        ? 'No monthly runs logged yet. Log the first run!'
                        : 'Configure Supabase in .env.local to view live individual rankings.'}
                    </td>
                  </tr>
                ) : (
                  topAthletes.map((row) => (
                    <tr key={row.athlete_id} className="hover:bg-canvas/60">
                      <td className="px-4 py-3 font-display font-bold tabular-nums text-ink-secondary">
                        {row.rank}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-ink">{row.full_name}</div>
                        <div className="text-[11px] text-ink-muted tabular-nums">
                          {formatHours(row.moving_hours)} · {row.run_count} runs
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right font-display font-bold text-ink tabular-nums">
                        {formatDistance(row.total_distance_km, 1)} km
                      </td>
                      <td className="px-4 py-3 text-right">
                        <SyncStatusBadge lastSyncedAt={row.last_synced_at} compact />
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Clubs Preview */}
        <div className="card-surface overflow-hidden">
          <div className="flex items-center justify-between border-b border-border px-5 py-4">
            <h2 className="font-display text-base font-bold text-ink">
              Top Clubs · This Month
            </h2>
            <Link
              href="/clubs"
              className="inline-flex items-center gap-1 text-xs font-semibold text-accent hover:text-accent-hover"
            >
              Browse clubs
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-surface-muted/60 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                <tr>
                  <th className="px-4 py-2.5 w-12">#</th>
                  <th className="px-4 py-2.5">Club</th>
                  <th className="px-4 py-2.5 text-right">Total</th>
                  <th className="px-4 py-2.5 text-right">Avg/Member</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {topClubs.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-5 py-8 text-center text-xs text-ink-muted">
                      {configured
                        ? 'No approved clubs yet. Request one on the Clubs page!'
                        : 'Configure Supabase in .env.local to view live club rankings.'}
                    </td>
                  </tr>
                ) : (
                  topClubs.map((club) => (
                    <tr key={club.club_id} className="hover:bg-canvas/60">
                      <td className="px-4 py-3 font-display font-bold tabular-nums text-ink-secondary">
                        {club.rank}
                      </td>
                      <td className="px-4 py-3">
                        <Link
                          href={`/clubs/${club.club_id}`}
                          className="font-semibold text-ink hover:text-accent"
                        >
                          {club.club_name}
                        </Link>
                        <div className="text-[11px] text-ink-muted tabular-nums">
                          {club.member_count} member{club.member_count === 1 ? '' : 's'}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right font-display font-bold text-ink tabular-nums">
                        {formatDistance(club.total_distance_km, 1)} km
                      </td>
                      <td className="px-4 py-3 text-right text-ink-secondary tabular-nums">
                        {formatDistance(club.avg_distance_per_member, 1)} km
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </div>
  );
}
