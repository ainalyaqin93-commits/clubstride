import type { Metadata } from 'next';
import { Inter, Plus_Jakarta_Sans } from 'next/font/google';
import './globals.css';
import { Navbar } from '@/components/Navbar';
import { Footer } from '@/components/Footer';
import { SetupBanner } from '@/components/SetupBanner';
import { isSupabaseConfigured } from '@/lib/supabase/config';
import { createClient } from '@/lib/supabase/server';

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter',
  display: 'swap',
});

const jakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  variable: '--font-jakarta',
  weight: ['500', '600', '700', '800'],
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'ClubStride — Run Together. Rank Further.',
  description:
    'Free-tier running club dashboard powered by Supabase. Log runs manually, batch-upload .fit/.gpx files, sync via Intervals.icu, and climb global individual and club leaderboards.',
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const configured = isSupabaseConfigured();
  let initialUserEmail: string | null = null;
  let initialAthlete: {
    fullName: string;
    avatarUrl: string | null;
    subtitle: string | null;
  } | null = null;

  if (configured) {
    const supabase = await createClient();
    if (supabase) {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (user) {
        initialUserEmail = user.email ?? null;
        const [{ data: athleteRow }, { data: firstClub }] = await Promise.all([
          supabase
            .from('athletes')
            .select('full_name, avatar_url, city')
            .eq('id', user.id)
            .maybeSingle(),
          supabase
            .from('club_members')
            .select('clubs ( name )')
            .eq('athlete_id', user.id)
            .limit(1)
            .maybeSingle(),
        ]);

        const clubRel = firstClub?.clubs as unknown as { name?: string } | null;
        const primaryClub = clubRel?.name ?? null;
        initialAthlete = {
          fullName:
            athleteRow?.full_name ||
            (user.user_metadata?.full_name as string | undefined) ||
            user.email?.split('@')[0] ||
            'Runner',
          avatarUrl: athleteRow?.avatar_url ?? null,
          subtitle: primaryClub || athleteRow?.city || user.email || null,
        };
      }
    }
  }

  return (
    <html lang="en" className={`${inter.variable} ${jakarta.variable}`}>
      <body className="min-h-screen flex flex-col bg-canvas text-ink">
        <Navbar
          isConfigured={configured}
          initialUserEmail={initialUserEmail}
          initialAthlete={initialAthlete}
        />
        {!configured && <SetupBanner />}
        <main className="flex-1">{children}</main>
        <Footer />
      </body>
    </html>
  );
}
