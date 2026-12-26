import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get('code');
  const next = searchParams.get('next') ?? '/';

  if (code) {
    const supabase = await createClient();
    if (supabase) {
      const { error } = await supabase.auth.exchangeCodeForSession(code);
      if (!error) {
        // Ensure the authenticated user has a matching row in athletes
        const {
          data: { user },
        } = await supabase.auth.getUser();

        if (user) {
          const fallbackName =
            user.user_metadata?.full_name ||
            user.user_metadata?.name ||
            user.email?.split('@')[0] ||
            'Runner';

          await supabase.from('athletes').upsert(
            {
              id: user.id,
              email: user.email ?? null,
              full_name: fallbackName,
              avatar_url: user.user_metadata?.avatar_url ?? null,
            },
            { onConflict: 'id', ignoreDuplicates: true }
          );
        }

        const safeNext = next.startsWith('/') ? next : '/';
        return NextResponse.redirect(`${origin}${safeNext}`);
      }
    }
  }

  return NextResponse.redirect(`${origin}/login?error=Could+not+verify+authentication+session`);
}
