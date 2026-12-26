import { createClient } from '@/lib/supabase/server';
import { isSupabaseConfigured } from '@/lib/supabase/config';
import { LeaderboardClient } from '@/components/LeaderboardClient';
import type { ClubLeaderboardRow, IndividualLeaderboardRow } from '@/types/database';

export const dynamic = 'force-dynamic';

export default async function LeaderboardsPage() {
  const configured = isSupabaseConfigured();
  let individualYearly: IndividualLeaderboardRow[] = [];
  let individualMonthly: IndividualLeaderboardRow[] = [];
  let clubsYearly: ClubLeaderboardRow[] = [];
  let clubsMonthly: ClubLeaderboardRow[] = [];

  if (configured) {
    const supabase = await createClient();
    if (supabase) {
      const [indY, indM, clubY, clubM] = await Promise.all([
        supabase.from('leaderboard_individual_yearly').select('*').limit(100),
        supabase.from('leaderboard_individual_monthly').select('*').limit(100),
        supabase.from('leaderboard_clubs_yearly').select('*').limit(100),
        supabase.from('leaderboard_clubs_monthly').select('*').limit(100),
      ]);

      individualYearly = (indY.data ?? []) as IndividualLeaderboardRow[];
      individualMonthly = (indM.data ?? []) as IndividualLeaderboardRow[];
      clubsYearly = (clubY.data ?? []) as ClubLeaderboardRow[];
      clubsMonthly = (clubM.data ?? []) as ClubLeaderboardRow[];
    }
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <div className="mb-8">
        <h1 className="font-display text-3xl font-bold tracking-tight text-ink">
          Global Leaderboards
        </h1>
        <p className="mt-1.5 text-sm text-ink-secondary">
          100% live rankings read directly from Supabase individual and club leaderboard views.
        </p>
      </div>

      <LeaderboardClient
        configured={configured}
        individualYearly={individualYearly}
        individualMonthly={individualMonthly}
        clubsYearly={clubsYearly}
        clubsMonthly={clubsMonthly}
      />
    </div>
  );
}
