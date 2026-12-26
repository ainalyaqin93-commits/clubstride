import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, MapPin, Users, Trophy, Activity } from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import { isSupabaseConfigured } from '@/lib/supabase/config';
import { SyncStatusBadge } from '@/components/SyncStatusBadge';
import { ClubMembershipButton } from '@/components/ClubMembershipButton';
import { formatDistance, formatHours, formatDateShort } from '@/lib/format';
import type { Club, IndividualLeaderboardRow } from '@/types/database';

export const dynamic = 'force-dynamic';

export default async function ClubDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const configured = isSupabaseConfigured();

  if (!configured) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6">
        <Link
          href="/clubs"
          className="mb-6 inline-flex items-center gap-1.5 text-sm font-medium text-ink-secondary hover:text-ink"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Clubs
        </Link>
        <div className="card-surface p-8 text-center">
          <h1 className="font-display text-2xl font-bold text-ink">Supabase Not Connected</h1>
          <p className="mt-2 text-sm text-ink-secondary">
            Add your Supabase credentials to <code className="font-mono">.env.local</code> to view live club rosters and member stats.
          </p>
        </div>
      </div>
    );
  }

  const supabase = await createClient();
  if (!supabase) return notFound();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { data: clubData } = await supabase
    .from('clubs')
    .select('*')
    .eq('id', id)
    .maybeSingle();

  if (!clubData) {
    notFound();
  }

  const club = clubData as Club;

  const [{ data: memberRows }, { data: yearlyStats }, { data: userMemberships }] =
    await Promise.all([
      supabase.from('club_members').select('athlete_id, role, joined_at').eq('club_id', id),
      supabase.from('leaderboard_individual_yearly').select('*'),
      user
        ? supabase.from('club_members').select('club_id').eq('athlete_id', user.id)
        : Promise.resolve({ data: [] }),
    ]);

  const statsByAthlete = new Map<string, IndividualLeaderboardRow>();
  for (const row of (yearlyStats ?? []) as IndividualLeaderboardRow[]) {
    statsByAthlete.set(row.athlete_id, row);
  }

  const members = (memberRows ?? [])
    .map((m) => {
      const stat = statsByAthlete.get(m.athlete_id);
      return {
        athlete_id: m.athlete_id,
        role: m.role,
        joined_at: m.joined_at,
        full_name: stat?.full_name ?? 'Runner',
        city: stat?.city ?? null,
        total_distance_km: Number(stat?.total_distance_km ?? 0),
        moving_hours: Number(stat?.moving_hours ?? 0),
        run_count: Number(stat?.run_count ?? 0),
        last_synced_at: stat?.last_synced_at ?? null,
        last_activity_date: stat?.last_activity_date ?? null,
      };
    })
    .sort((a, b) => b.total_distance_km - a.total_distance_km);

  const totalDistance = members.reduce((sum, m) => sum + m.total_distance_km, 0);
  const avgDistance = members.length > 0 ? totalDistance / members.length : 0;
  const totalRuns = members.reduce((sum, m) => sum + m.run_count, 0);
  const isMember = Boolean(user && memberRows?.some((m) => m.athlete_id === user.id));
  const joinedCount = userMemberships?.length ?? 0;

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 space-y-8">
      <Link
        href="/clubs"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-secondary hover:text-ink"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to Clubs
      </Link>

      {/* Club Header */}
      <div className="card-surface p-6 sm:p-8 flex flex-col gap-6 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="font-display text-3xl font-bold tracking-tight text-ink">
              {club.name}
            </h1>
            {club.status === 'pending' && (
              <span className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
                Pending Approval
              </span>
            )}
          </div>

          {(club.city || club.country) && (
            <p className="flex items-center gap-1.5 text-sm text-ink-muted">
              <MapPin className="h-4 w-4" />
              {[club.city, club.country].filter(Boolean).join(', ')}
            </p>
          )}

          <p className="max-w-2xl text-sm text-ink-secondary">
            {club.description || 'Community running club competing on ClubStride.'}
          </p>
        </div>

        <ClubMembershipButton
          clubId={club.id}
          userId={user?.id ?? null}
          initialIsMember={isMember}
          joinedCount={joinedCount}
        />
      </div>

      {/* Club Metrics */}
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="card-surface p-5">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-ink-muted">
            <span>Total Yearly Distance</span>
            <Trophy className="h-4 w-4 text-accent" />
          </div>
          <div className="mt-2 font-display text-3xl font-bold text-ink tabular-nums">
            {formatDistance(totalDistance, 1)} km
          </div>
          <p className="mt-1 text-xs text-ink-muted">{totalRuns} total runs logged</p>
        </div>

        <div className="card-surface p-5">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-ink-muted">
            <span>Average per Member</span>
            <Activity className="h-4 w-4 text-accent" />
          </div>
          <div className="mt-2 font-display text-3xl font-bold text-ink tabular-nums">
            {formatDistance(avgDistance, 1)} km
          </div>
          <p className="mt-1 text-xs text-ink-muted">Yearly mean across roster</p>
        </div>

        <div className="card-surface p-5">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-ink-muted">
            <span>Active Roster</span>
            <Users className="h-4 w-4 text-accent" />
          </div>
          <div className="mt-2 font-display text-3xl font-bold text-ink tabular-nums">
            {members.length}
          </div>
          <p className="mt-1 text-xs text-ink-muted">Registered athletes</p>
        </div>
      </div>

      {/* Roster Table */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-xl font-bold text-ink">Club Members & Yearly Stats</h2>
          <Link href="/log" className="btn-secondary px-3.5 py-1.5 text-xs font-semibold">
            Log a Run
          </Link>
        </div>

        <div className="card-surface overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-surface-muted/70 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                <tr>
                  <th className="px-4 py-3 w-16">#</th>
                  <th className="px-4 py-3">Athlete</th>
                  <th className="px-4 py-3">Role</th>
                  <th className="px-4 py-3 text-right">Distance (km)</th>
                  <th className="px-4 py-3 text-right">Moving Hours</th>
                  <th className="px-4 py-3 text-right">Runs</th>
                  <th className="px-4 py-3 text-right">Last Run</th>
                  <th className="px-4 py-3 text-right">Sync Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border bg-surface">
                {members.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-6 py-10 text-center text-sm text-ink-muted">
                      No members in this club yet. Be the first to join!
                    </td>
                  </tr>
                ) : (
                  members.map((member, index) => (
                    <tr key={member.athlete_id} className="hover:bg-canvas/70 transition-colors">
                      <td className="px-4 py-3.5 font-display font-bold text-ink-secondary tabular-nums">
                        {index + 1}
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="font-semibold text-ink">{member.full_name}</div>
                        {member.city && <div className="text-xs text-ink-muted">{member.city}</div>}
                      </td>
                      <td className="px-4 py-3.5">
                        <span className="rounded-full bg-surface-muted px-2.5 py-0.5 text-[11px] font-medium capitalize text-ink-secondary">
                          {member.role}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-right font-display font-bold text-ink tabular-nums">
                        {formatDistance(member.total_distance_km, 1)}
                      </td>
                      <td className="px-4 py-3.5 text-right text-ink-secondary tabular-nums">
                        {formatHours(member.moving_hours)}
                      </td>
                      <td className="px-4 py-3.5 text-right text-ink-secondary tabular-nums">
                        {member.run_count}
                      </td>
                      <td className="px-4 py-3.5 text-right text-xs text-ink-muted tabular-nums">
                        {formatDateShort(member.last_activity_date)}
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        <SyncStatusBadge lastSyncedAt={member.last_synced_at} />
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
