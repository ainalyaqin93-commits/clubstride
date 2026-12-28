import { NextResponse } from 'next/server';
import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { createAdminClient } from '@/lib/supabase/admin';
import { getSupabaseEnv, isSupabaseConfigured } from '@/lib/supabase/config';

async function handleDeleteAccount(request: Request) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { error: 'Supabase is not configured on this server.' },
      { status: 500 }
    );
  }

  const cookieStore = await cookies();
  const pendingCookies: Array<{
    name: string;
    value: string;
    options?: Parameters<typeof cookieStore.set>[2];
  }> = [];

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
          // Cookies are mirrored onto the response below.
        }
      },
    },
  });

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return NextResponse.json(
      { error: 'You must be signed in to delete your account.' },
      { status: 401 }
    );
  }

  // Optional confirmation guard if caller sends JSON body
  try {
    const contentType = request.headers.get('content-type') ?? '';
    if (contentType.includes('application/json')) {
      const body = (await request.json().catch(() => null)) as { confirmation?: string } | null;
      if (body?.confirmation !== undefined && body.confirmation !== 'DELETE') {
        return NextResponse.json(
          { error: 'Please type DELETE to confirm permanent account deletion.' },
          { status: 400 }
        );
      }
    }
  } catch {
    // Ignore empty body
  }

  const admin = createAdminClient();
  if (!admin) {
    return NextResponse.json(
      { error: 'Server admin credentials (SUPABASE_SERVICE_ROLE_KEY) are not configured.' },
      { status: 500 }
    );
  }

  const userId = user.id;

  // Delete related rows explicitly in case any foreign key lacks ON DELETE CASCADE
  const cleanupSteps: Array<{ table: string; column: string }> = [
    { table: 'activity_cache', column: 'athlete_id' },
    { table: 'monthly_stats', column: 'athlete_id' },
    { table: 'club_members', column: 'athlete_id' },
    { table: 'athletes', column: 'id' },
  ];

  for (const step of cleanupSteps) {
    const { error } = await admin.from(step.table).delete().eq(step.column, userId);
    if (error && error.code !== '42P01') {
      console.error(`[account/delete] Failed deleting from ${step.table}:`, error);
      return NextResponse.json(
        { error: `Failed to remove data from ${step.table}: ${error.message}` },
        { status: 500 }
      );
    }
  }

  // Permanently delete the user from auth.users
  const { error: deleteUserError } = await admin.auth.admin.deleteUser(userId);
  if (deleteUserError) {
    console.error('[account/delete] Failed deleting auth user:', deleteUserError);
    return NextResponse.json(
      { error: `Failed to delete authentication account: ${deleteUserError.message}` },
      { status: 500 }
    );
  }

  // Sign out session cleanly
  try {
    await supabase.auth.signOut();
  } catch {
    // User is already deleted; proceed to clear cookies.
  }

  const response = NextResponse.json({ success: true });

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

export async function DELETE(request: Request) {
  return handleDeleteAccount(request);
}

export async function POST(request: Request) {
  return handleDeleteAccount(request);
}
