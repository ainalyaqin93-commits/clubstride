import Link from 'next/link';
import { redirect } from 'next/navigation';
import {
  MapPin,
  Users,
  CheckCircle2,
  AlertCircle,
  Trophy,
  Flame,
  Calendar,
  Activity,
  Settings,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import { isSupabaseConfigured } from '@/lib/supabase/config';
import { formatDistance } from '@/lib/format';
import { DEFAULT_AVATARS } from '@/lib/avatars';
import { SyncStatusBadge } from '@/components/SyncStatusBadge';
import { ProfileFormClient } from '@/components/ProfileFormClient';
import { DeleteAccountDangerZone } from '@/components/DeleteAccountDangerZone';
import type { Athlete } from '@/types/database';

export const dynamic = 'force-dynamic';

interface ProfilePageProps {
  searchParams: Promise<{
    success?: string;
    error?: string;
  }>;
}

function getMalaysiaDateStr(offsetDays = 0): string {
  const date = new Date(Date.now() + offsetDays * 24 * 60 * 60 * 1000);
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kuala_Lumpur',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

function computeStreakDays(dates: string[]): number {
  const uniqueDates = new Set(dates);
  if (uniqueDates.size === 0) return 0;

  let streak = 0;
  let offset = 0;
  const today = getMalaysiaDateStr(0);
  const yesterday = getMalaysiaDateStr(-1);

  if (!uniqueDates.has(today) && uniqueDates.has(yesterday)) {
    offset = -1;
  }

  while (uniqueDates.has(getMalaysiaDateStr(offset))) {
    streak += 1;
    offset -= 1;
  }

  return streak;
}

export default async function ProfilePage({ searchParams }: ProfilePageProps) {
  const params = await searchParams;
  const successMessage = params.success ?? null;
  const errorMessage = params.error ?? null;
  const configured = isSupabaseConfigured();

  if (!configured) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6">
        <div className="card-surface p-8 text-center">
          <h1 className="font-display text-2xl font-bold text-ink">Supabase Not Connected</h1>
          <p className="mt-2 text-sm text-ink-secondary">
            Configure <code className="font-mono">.env.local</code> to view and edit your athlete profile.
          </p>
        </div>
      </div>
    );
  }

  const supabase = await createClient();
  if (!supabase) {
    redirect('/login');
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect('/login?error=Please+sign+in+to+view+your+athlete+profile.');
  }

  const [{ data: athleteRow }, { data: membershipRows }, { data: monthlyRows }, { data: activityDates }] =
    await Promise.all([
      supabase.from('athletes').select('*').eq('id', user.id).maybeSingle(),
      supabase
        .from('club_members')
        .select('club_id, role, clubs ( id, name, city )')
        .eq('athlete_id', user.id)
        .limit(3),
      supabase
        .from('monthly_stats')
        .select('year, month, total_distance_km, run_count')
        .eq('athlete_id', user.id),
      supabase
        .from('activity_cache')
        .select('activity_date, distance_km, verification_status')
        .eq('athlete_id', user.id)
        .neq('verification_status', 'rejected'),
    ]);

  const athlete: Athlete = (athleteRow as Athlete | null) ?? {
    id: user.id,
    email: user.email ?? null,
    full_name:
      (user.user_metadata?.full_name as string | undefined) ||
      user.email?.split('@')[0] ||
      'Runner',
    avatar_url: DEFAULT_AVATARS[0].src,
    bio: null,
    city: null,
    intervals_athlete_id: null,
    intervals_api_key: null,
    last_synced_at: null,
    last_activity_date: null,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };

  // Joined clubs (up to 3)
  const joinedClubs = (membershipRows ?? [])
    .map((m) => {
      const rel = m.clubs as unknown as { id: string; name: string; city: string | null } | null;
      return rel ? { id: rel.id, name: rel.name, city: rel.city, role: m.role as string } : null;
    })
    .filter(Boolean) as Array<{ id: string; name: string; city: string | null; role: string }>;

  // Calculate stats summary from monthly_stats + activity_cache
  const nowStr = getMalaysiaDateStr(0);
  const currentYear = Number(nowStr.slice(0, 4));
  const currentMonth = Number(nowStr.slice(5, 7));

  let totalDistance = 0;
  let totalRuns = 0;
  let monthlyDistance = 0;

  if (monthlyRows && monthlyRows.length > 0) {
    for (const row of monthlyRows) {
      totalDistance += Number(row.total_distance_km ?? 0);
      totalRuns += Number(row.run_count ?? 0);
      if (Number(row.year) === currentYear && Number(row.month) === currentMonth) {
        monthlyDistance += Number(row.total_distance_km ?? 0);
      }
    }
  } else if (activityDates && activityDates.length > 0) {
    for (const act of activityDates) {
      const d = Number(act.distance_km ?? 0);
      totalDistance += d;
      totalRuns += 1;
      if (String(act.activity_date).startsWith(`${currentYear}-${String(currentMonth).padStart(2, '0')}`)) {
        monthlyDistance += d;
      }
    }
  }

  const streakDays = computeStreakDays((activityDates ?? []).map((a) => String(a.activity_date)));
  const avatarSrc = athlete.avatar_url || DEFAULT_AVATARS[0].src;
  const displayLocation = athlete.location || athlete.city || null;

  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 space-y-6">
      {/* Strava-style Athlete Header Card */}
      <section className="card-surface overflow-hidden">
        <div className="h-24 bg-gradient-to-r from-ink via-[#26292E] to-accent/90" />
        <div className="px-6 pb-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div className="-mt-12 flex flex-col gap-3 sm:flex-row sm:items-end">
              <div className="h-24 w-24 shrink-0 overflow-hidden rounded-full border-4 border-surface bg-surface-muted shadow-sm">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={avatarSrc}
                  alt={athlete.full_name}
                  className="h-full w-full object-cover"
                />
              </div>

              <div className="pb-0.5">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="font-display text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">
                    {athlete.full_name}
                  </h1>
                  <SyncStatusBadge lastSyncedAt={athlete.last_synced_at} compact />
                </div>

                {displayLocation && (
                  <p className="mt-0.5 flex items-center gap-1 text-xs font-medium text-ink-muted">
                    <MapPin className="h-3.5 w-3.5" />
                    {displayLocation}
                  </p>
                )}
              </div>
            </div>

            <Link
              href="/settings"
              className="btn-secondary inline-flex w-fit items-center gap-1.5 px-3.5 py-2 text-xs font-semibold"
            >
              <Settings className="h-3.5 w-3.5" />
              Account Settings
            </Link>
          </div>

          {athlete.bio && (
            <p className="mt-4 max-w-2xl text-sm text-ink-secondary">{athlete.bio}</p>
          )}

          {/* Club Badges (up to 3 clubs) */}
          <div className="mt-4 flex flex-wrap items-center gap-2">
            {joinedClubs.length > 0 ? (
              joinedClubs.map((club) => (
                <Link
                  key={club.id}
                  href={`/clubs/${club.id}`}
                  className="inline-flex items-center gap-1.5 rounded-full border border-border bg-canvas px-3 py-1 text-xs font-semibold text-ink hover:border-accent/40 hover:text-accent transition-colors"
                >
                  <Users className="h-3 w-3 text-accent" />
                  {club.name}
                </Link>
              ))
            ) : (
              <Link
                href="/clubs"
                className="inline-flex items-center gap-1.5 rounded-full border border-dashed border-border-strong px-3 py-1 text-xs font-medium text-ink-muted hover:text-ink"
              >
                <Users className="h-3 w-3" />
                Join up to 3 clubs
              </Link>
            )}
          </div>
        </div>
      </section>

      {/* Stats Summary Strip */}
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
        <div className="card-surface p-4">
          <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
            <span>Total Distance</span>
            <Trophy className="h-3.5 w-3.5 text-accent" />
          </div>
          <div className="mt-2 font-display text-2xl font-bold text-ink tabular-nums">
            {formatDistance(totalDistance, 1)} <span className="text-xs font-medium text-ink-muted">km</span>
          </div>
        </div>

        <div className="card-surface p-4">
          <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
            <span>Total Runs</span>
            <Activity className="h-3.5 w-3.5 text-accent" />
          </div>
          <div className="mt-2 font-display text-2xl font-bold text-ink tabular-nums">
            {totalRuns}
          </div>
        </div>

        <div className="card-surface p-4">
          <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
            <span>This Month</span>
            <Calendar className="h-3.5 w-3.5 text-accent" />
          </div>
          <div className="mt-2 font-display text-2xl font-bold text-ink tabular-nums">
            {formatDistance(monthlyDistance, 1)} <span className="text-xs font-medium text-ink-muted">km</span>
          </div>
        </div>

        <div className="card-surface p-4">
          <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
            <span>Current Streak</span>
            <Flame className="h-3.5 w-3.5 text-accent" />
          </div>
          <div className="mt-2 font-display text-2xl font-bold text-ink tabular-nums">
            {streakDays} <span className="text-xs font-medium text-ink-muted">{streakDays === 1 ? 'day' : 'days'}</span>
          </div>
        </div>
      </section>

      {successMessage && (
        <div
          role="status"
          className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
        >
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
          <span>{successMessage}</span>
        </div>
      )}

      {errorMessage && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
          <span>{errorMessage}</span>
        </div>
      )}

      {/* Editable Profile, Avatar Picker, PBs, Gear & Privacy Form */}
      <ProfileFormClient athlete={athlete} />

      {/* Danger Zone: Self-Service Account Deletion */}
      <DeleteAccountDangerZone />
    </div>
  );
}
