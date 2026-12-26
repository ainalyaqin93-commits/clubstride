'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { Trophy, Users, Search, ArrowRight, BarChart3, Clock } from 'lucide-react';
import { SyncStatusBadge } from '@/components/SyncStatusBadge';
import { formatDistance, formatHours } from '@/lib/format';
import type { ClubLeaderboardRow, IndividualLeaderboardRow } from '@/types/database';

interface LeaderboardClientProps {
  configured: boolean;
  individualYearly: IndividualLeaderboardRow[];
  individualMonthly: IndividualLeaderboardRow[];
  clubsYearly: ClubLeaderboardRow[];
  clubsMonthly: ClubLeaderboardRow[];
}

export function LeaderboardClient({
  configured,
  individualYearly,
  individualMonthly,
  clubsYearly,
  clubsMonthly,
}: LeaderboardClientProps) {
  const [boardType, setBoardType] = useState<'individual' | 'clubs'>('individual');
  const [timeframe, setTimeframe] = useState<'monthly' | 'yearly'>('monthly');
  const [clubMetric, setClubMetric] = useState<'total' | 'average'>('total');
  const [search, setSearch] = useState('');

  const individualRows = useMemo(() => {
    const base = timeframe === 'monthly' ? individualMonthly : individualYearly;
    const q = search.trim().toLowerCase();
    if (!q) return base;
    return base.filter(
      (r) =>
        r.full_name.toLowerCase().includes(q) ||
        (r.city ?? '').toLowerCase().includes(q)
    );
  }, [timeframe, individualMonthly, individualYearly, search]);

  const clubRows = useMemo(() => {
    const base = timeframe === 'monthly' ? clubsMonthly : clubsYearly;
    const q = search.trim().toLowerCase();
    const filtered = q
      ? base.filter(
          (r) =>
            r.club_name.toLowerCase().includes(q) ||
            (r.city ?? '').toLowerCase().includes(q) ||
            (r.country ?? '').toLowerCase().includes(q)
        )
      : [...base];

    filtered.sort((a, b) => {
      if (clubMetric === 'average') {
        return Number(b.avg_distance_per_member) - Number(a.avg_distance_per_member);
      }
      return Number(b.total_distance_km) - Number(a.total_distance_km);
    });

    return filtered.map((row, index) => ({
      ...row,
      displayRank: index + 1,
    }));
  }, [timeframe, clubsMonthly, clubsYearly, clubMetric, search]);

  return (
    <div className="space-y-6">
      {/* Controls Bar */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2.5">
          {/* Individual vs Clubs */}
          <div className="inline-flex rounded-xl border border-border bg-surface p-1">
            <button
              type="button"
              onClick={() => setBoardType('individual')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-sm font-semibold transition-colors cursor-pointer ${
                boardType === 'individual'
                  ? 'bg-ink text-white'
                  : 'text-ink-secondary hover:text-ink'
              }`}
            >
              <Trophy className="h-4 w-4" />
              Individual
            </button>
            <button
              type="button"
              onClick={() => setBoardType('clubs')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-sm font-semibold transition-colors cursor-pointer ${
                boardType === 'clubs'
                  ? 'bg-ink text-white'
                  : 'text-ink-secondary hover:text-ink'
              }`}
            >
              <Users className="h-4 w-4" />
              Clubs
            </button>
          </div>

          {/* Monthly vs Yearly */}
          <div className="inline-flex rounded-xl border border-border bg-surface p-1">
            <button
              type="button"
              onClick={() => setTimeframe('monthly')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                timeframe === 'monthly'
                  ? 'bg-accent-soft text-accent'
                  : 'text-ink-secondary hover:text-ink'
              }`}
            >
              <Clock className="h-3.5 w-3.5" />
              Monthly
            </button>
            <button
              type="button"
              onClick={() => setTimeframe('yearly')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                timeframe === 'yearly'
                  ? 'bg-accent-soft text-accent'
                  : 'text-ink-secondary hover:text-ink'
              }`}
            >
              Yearly
            </button>
          </div>

          {/* Total vs Average toggle for Clubs */}
          {boardType === 'clubs' && (
            <div className="inline-flex rounded-xl border border-border bg-surface p-1">
              <button
                type="button"
                onClick={() => setClubMetric('total')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                  clubMetric === 'total'
                    ? 'bg-surface-muted text-ink'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                <BarChart3 className="h-3.5 w-3.5" />
                Total Mileage
              </button>
              <button
                type="button"
                onClick={() => setClubMetric('average')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                  clubMetric === 'average'
                    ? 'bg-surface-muted text-ink'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                Avg per Member
              </button>
            </div>
          )}
        </div>

        {/* Search */}
        <div className="relative w-full lg:w-64">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={boardType === 'individual' ? 'Search athletes...' : 'Search clubs...'}
            className="input-field py-2 pl-9 text-sm"
          />
        </div>
      </div>

      {/* Sync Badge Legend (Individual) */}
      {boardType === 'individual' && (
        <div className="flex flex-wrap items-center gap-4 text-xs text-ink-muted">
          <span className="font-medium text-ink-secondary">Sync Status Legend:</span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-emerald-500" />
            Green: Within 24h
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-amber-500" />
            Yellow: 2–6 days ago
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-red-500" />
            Red: Over 7 days ago
          </span>
        </div>
      )}

      {/* Table */}
      <div className="card-surface overflow-hidden">
        {boardType === 'individual' ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-surface-muted/70 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                <tr>
                  <th className="px-4 py-3 w-16">Rank</th>
                  <th className="px-4 py-3">Athlete</th>
                  <th className="px-4 py-3 text-right">Total Distance</th>
                  <th className="px-4 py-3 text-right">Moving Hours</th>
                  <th className="px-4 py-3 text-right">Runs</th>
                  <th className="px-4 py-3 text-right">Sync Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border bg-surface">
                {individualRows.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-6 py-12 text-center text-sm text-ink-muted">
                      {configured
                        ? 'No athletes found in this leaderboard view yet. Log a run to claim the #1 spot!'
                        : 'Connect Supabase in .env.local to load live rankings from leaderboard_individual_monthly / leaderboard_individual_yearly.'}
                    </td>
                  </tr>
                ) : (
                  individualRows.map((row) => (
                    <tr key={row.athlete_id} className="hover:bg-canvas/70 transition-colors">
                      <td className="px-4 py-3.5 font-display font-bold tabular-nums">
                        <span
                          className={`inline-flex h-7 w-7 items-center justify-center rounded-lg text-xs ${
                            Number(row.rank) === 1
                              ? 'bg-accent text-white'
                              : Number(row.rank) <= 3
                                ? 'bg-ink text-white'
                                : 'bg-surface-muted text-ink-secondary'
                          }`}
                        >
                          {row.rank}
                        </span>
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="font-semibold text-ink">{row.full_name}</div>
                        {row.city && <div className="text-xs text-ink-muted">{row.city}</div>}
                      </td>
                      <td className="px-4 py-3.5 text-right font-display font-bold text-ink tabular-nums">
                        {formatDistance(row.total_distance_km, 1)} km
                      </td>
                      <td className="px-4 py-3.5 text-right text-ink-secondary tabular-nums">
                        {formatHours(row.moving_hours)}
                      </td>
                      <td className="px-4 py-3.5 text-right text-ink-secondary tabular-nums">
                        <div className="inline-flex flex-col items-end gap-1">
                          <span className="inline-flex items-center gap-1 font-medium text-ink">
                            {row.run_count}
                            {row.run_count > 0 && (
                              <span
                                title="Verified runs counted in official totals"
                                className="inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700"
                              >
                                Verified
                              </span>
                            )}
                          </span>
                          {(row.pending_run_count ?? 0) > 0 && (
                            <span
                              title="Runs awaiting admin approval"
                              className="inline-flex items-center rounded-full border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800"
                            >
                              {row.pending_run_count} pending
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        <SyncStatusBadge lastSyncedAt={row.last_synced_at} />
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-surface-muted/70 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                <tr>
                  <th className="px-4 py-3 w-16">Rank</th>
                  <th className="px-4 py-3">Club</th>
                  <th className="px-4 py-3 text-right">Members</th>
                  <th className="px-4 py-3 text-right">
                    {clubMetric === 'total' ? 'Total Mileage' : 'Avg / Member'}
                  </th>
                  <th className="px-4 py-3 text-right">
                    {clubMetric === 'total' ? 'Avg / Member' : 'Total Mileage'}
                  </th>
                  <th className="px-4 py-3 text-right">Moving Hours</th>
                  <th className="px-4 py-3 text-right w-20">View</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border bg-surface">
                {clubRows.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-6 py-12 text-center text-sm text-ink-muted">
                      {configured
                        ? 'No approved clubs found yet. Request a club on the Clubs page to get started.'
                        : 'Connect Supabase in .env.local to load live rankings from leaderboard_clubs_monthly / leaderboard_clubs_yearly.'}
                    </td>
                  </tr>
                ) : (
                  clubRows.map((club) => (
                    <tr key={club.club_id} className="hover:bg-canvas/70 transition-colors">
                      <td className="px-4 py-3.5 font-display font-bold tabular-nums">
                        <span
                          className={`inline-flex h-7 w-7 items-center justify-center rounded-lg text-xs ${
                            club.displayRank === 1
                              ? 'bg-accent text-white'
                              : club.displayRank <= 3
                                ? 'bg-ink text-white'
                                : 'bg-surface-muted text-ink-secondary'
                          }`}
                        >
                          {club.displayRank}
                        </span>
                      </td>
                      <td className="px-4 py-3.5">
                        <Link
                          href={`/clubs/${club.club_id}`}
                          className="font-semibold text-ink hover:text-accent transition-colors"
                        >
                          {club.club_name}
                        </Link>
                        {(club.city || club.country) && (
                          <div className="text-xs text-ink-muted">
                            {[club.city, club.country].filter(Boolean).join(', ')}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-right text-ink-secondary tabular-nums">
                        {club.member_count}
                      </td>
                      <td className="px-4 py-3.5 text-right font-display font-bold text-ink tabular-nums">
                        {clubMetric === 'total'
                          ? `${formatDistance(club.total_distance_km, 1)} km`
                          : `${formatDistance(club.avg_distance_per_member, 1)} km`}
                      </td>
                      <td className="px-4 py-3.5 text-right text-ink-secondary tabular-nums">
                        {clubMetric === 'total'
                          ? `${formatDistance(club.avg_distance_per_member, 1)} km`
                          : `${formatDistance(club.total_distance_km, 1)} km`}
                      </td>
                      <td className="px-4 py-3.5 text-right text-ink-secondary tabular-nums">
                        {formatHours(club.total_moving_hours)}
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        <Link
                          href={`/clubs/${club.club_id}`}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border text-ink-secondary hover:bg-surface-muted hover:text-ink"
                          title={`Open ${club.club_name}`}
                        >
                          <ArrowRight className="h-4 w-4" />
                        </Link>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <p className="text-xs text-ink-muted">
        Source views:{' '}
        <code className="font-mono">
          {boardType === 'individual'
            ? timeframe === 'monthly'
              ? 'leaderboard_individual_monthly'
              : 'leaderboard_individual_yearly'
            : timeframe === 'monthly'
              ? 'leaderboard_clubs_monthly'
              : 'leaderboard_clubs_yearly'}
        </code>
      </p>
    </div>
  );
}
