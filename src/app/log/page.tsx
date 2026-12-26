import { createClient } from '@/lib/supabase/server';
import { isSupabaseConfigured } from '@/lib/supabase/config';
import { LogActivityClient } from '@/components/LogActivityClient';
import type { ActivityCache } from '@/types/database';

export const dynamic = 'force-dynamic';

interface LogPageProps {
  searchParams: Promise<{
    tab?: string;
    success?: string;
    error?: string;
  }>;
}

export default async function LogActivityPage({ searchParams }: LogPageProps) {
  const params = await searchParams;
  const initialTab: 'manual' | 'batch' = params.tab === 'upload' ? 'batch' : 'manual';
  const configured = isSupabaseConfigured();

  let serverUser: { id: string; email: string | null } | null = null;
  let recentActivities: ActivityCache[] = [];

  if (configured) {
    const supabase = await createClient();
    if (supabase) {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (user) {
        serverUser = {
          id: user.id,
          email: user.email ?? null,
        };

        const { data: rows } = await supabase
          .from('activity_cache')
          .select('*')
          .eq('athlete_id', user.id)
          .order('created_at', { ascending: false })
          .limit(8);

        recentActivities = (rows ?? []) as ActivityCache[];
      }
    }
  }

  return (
    <LogActivityClient
      configured={configured}
      initialTab={initialTab}
      serverUser={serverUser}
      initialSuccess={params.success ?? null}
      initialError={params.error ?? null}
      recentActivities={recentActivities}
    />
  );
}
