import { NextResponse } from 'next/server';
import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { getSupabaseEnv, isSupabaseConfigured } from '@/lib/supabase/config';

export async function POST(request: Request) {
  const cookieStore = await cookies();
  const pendingCookies: Array<{
    name: string;
    value: string;
    options?: Parameters<typeof cookieStore.set>[2];
  }> = [];

  if (isSupabaseConfigured()) {
    const { url, anonKey } = getSupabaseEnv();
    const supabase = createServerClient(url, anonKey, {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          pendingCookies.push(...cookiesToSet);
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options)
            );
          } catch {
            // Cookies are explicitly mirrored onto the redirect response below.
          }
        },
      },
    });

    await supabase.auth.signOut();
  }

  const contentType = request.headers.get('content-type') ?? '';
  const response = contentType.includes('application/json')
    ? NextResponse.json({ success: true })
    : NextResponse.redirect(new URL('/login', request.url), 303);

  pendingCookies.forEach(({ name, value, options }) => {
    response.cookies.set(name, value, options);
  });

  // Ensure any remaining Supabase auth cookies are cleared
  for (const cookie of cookieStore.getAll()) {
    if (cookie.name.startsWith('sb-') && cookie.name.includes('auth-token')) {
      response.cookies.delete(cookie.name);
    }
  }

  return response;
}
