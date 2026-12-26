import { NextResponse } from 'next/server';
import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { getSupabaseEnv, isSupabaseConfigured } from '@/lib/supabase/config';

async function parseCredentials(request: Request) {
  const contentType = request.headers.get('content-type') ?? '';
  if (contentType.includes('application/json')) {
    const body = (await request.json().catch(() => ({}))) as {
      email?: string;
      password?: string;
    };
    return {
      isJson: true,
      email: String(body.email ?? '').trim(),
      password: String(body.password ?? ''),
    };
  }

  const formData = await request.formData();
  return {
    isJson: false,
    email: String(formData.get('email') ?? '').trim(),
    password: String(formData.get('password') ?? ''),
  };
}

function errorResponse(
  request: Request,
  isJson: boolean,
  status: number,
  message: string
) {
  const label = `HTTP ${status}: ${message}`;
  if (isJson) {
    return NextResponse.json({ error: message, status }, { status });
  }
  const url = new URL('/login', request.url);
  url.searchParams.set('mode', 'signin');
  url.searchParams.set('error', label);
  return NextResponse.redirect(url, 303);
}

export async function POST(request: Request) {
  const { isJson, email, password } = await parseCredentials(request);

  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return errorResponse(request, isJson, 400, 'Please enter a valid email address.');
  }

  if (!password || password.length < 6) {
    return errorResponse(
      request,
      isJson,
      400,
      'Password must be at least 6 characters long.'
    );
  }

  if (!isSupabaseConfigured()) {
    return errorResponse(
      request,
      isJson,
      503,
      'Supabase is not configured. Check your .env.local variables.'
    );
  }

  const { url, anonKey } = getSupabaseEnv();
  const cookieStore = await cookies();
  const pendingCookies: Array<{
    name: string;
    value: string;
    options?: Parameters<typeof cookieStore.set>[2];
  }> = [];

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
          // Cookies are also explicitly attached to the response below.
        }
      },
    },
  });

  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password,
  });

  if (error || !data.user) {
    const status = (error as { status?: number } | null)?.status ?? 401;
    return errorResponse(
      request,
      isJson,
      status,
      error?.message || 'Invalid email or password.'
    );
  }

  // Ensure matching athletes row exists
  const fallbackName =
    data.user.user_metadata?.full_name ||
    data.user.user_metadata?.name ||
    data.user.email?.split('@')[0] ||
    'Runner';

  await supabase.from('athletes').upsert(
    {
      id: data.user.id,
      email: data.user.email ?? null,
      full_name: fallbackName,
      avatar_url: data.user.user_metadata?.avatar_url ?? null,
    },
    { onConflict: 'id', ignoreDuplicates: true }
  );

  const response = isJson
    ? NextResponse.json({
        success: true,
        redirectTo: '/',
        user: { id: data.user.id, email: data.user.email },
      })
    : NextResponse.redirect(new URL('/', request.url), 303);

  pendingCookies.forEach(({ name, value, options }) => {
    response.cookies.set(name, value, options);
  });

  return response;
}
