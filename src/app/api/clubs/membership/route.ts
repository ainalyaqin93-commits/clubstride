import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { isSupabaseConfigured } from '@/lib/supabase/config';

function redirectWithFeedback(
  request: Request,
  type: 'success' | 'error',
  text: string,
  redirectTo?: string | null
) {
  const safeTarget =
    redirectTo && redirectTo.startsWith('/') && !redirectTo.startsWith('//')
      ? redirectTo
      : '/clubs';
  const url = new URL(safeTarget, request.url);
  url.searchParams.set(type, text);
  return NextResponse.redirect(url, 303);
}

export async function POST(request: Request) {
  const formData = await request.formData();
  const action = String(formData.get('action') ?? '');
  const clubId = String(formData.get('clubId') ?? '').trim();
  const clubName = String(formData.get('clubName') ?? 'club').trim();
  const redirectTo = String(formData.get('redirectTo') ?? '/clubs').trim();

  if (!isSupabaseConfigured()) {
    return redirectWithFeedback(
      request,
      'error',
      'Connect Supabase in .env.local to manage club memberships.',
      redirectTo
    );
  }

  const supabase = await createClient();
  if (!supabase) {
    return redirectWithFeedback(
      request,
      'error',
      'Supabase client could not be initialized.',
      redirectTo
    );
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.redirect(
      new URL('/login?error=Please+sign+in+before+joining+or+leaving+a+club.', request.url),
      303
    );
  }

  if (!clubId) {
    return redirectWithFeedback(request, 'error', 'Missing club ID.', redirectTo);
  }

  if (action === 'join') {
    const { error } = await supabase.from('club_members').insert({
      club_id: clubId,
      athlete_id: user.id,
      role: 'member',
    });

    if (error) {
      const msg = error.message.includes('maximum of 3')
        ? 'You have already reached the maximum of 3 clubs per athlete (enforced by enforce_max_3_clubs). Leave a club first to join another.'
        : error.message;
      return redirectWithFeedback(request, 'error', msg, redirectTo);
    }

    return redirectWithFeedback(request, 'success', `Joined ${clubName}.`, redirectTo);
  }

  if (action === 'leave') {
    const { error } = await supabase
      .from('club_members')
      .delete()
      .eq('club_id', clubId)
      .eq('athlete_id', user.id);

    if (error) {
      return redirectWithFeedback(request, 'error', error.message, redirectTo);
    }

    return redirectWithFeedback(request, 'success', `Left ${clubName}.`, redirectTo);
  }

  return redirectWithFeedback(request, 'error', 'Invalid membership action.', redirectTo);
}
