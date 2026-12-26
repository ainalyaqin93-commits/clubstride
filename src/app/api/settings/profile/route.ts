import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { isSupabaseConfigured } from '@/lib/supabase/config';

function respond(
  request: Request,
  type: 'profileSuccess' | 'profileError',
  message: string,
  status = 200
) {
  const url = new URL('/settings', request.url);
  url.searchParams.set(type, type === 'profileError' ? `HTTP ${status}: ${message}` : message);
  return NextResponse.redirect(url, 303);
}

export async function POST(request: Request) {
  const formData = await request.formData();
  const fullName = String(formData.get('fullName') ?? '').trim();
  const city = String(formData.get('city') ?? '').trim();
  const bio = String(formData.get('bio') ?? '').trim();

  if (!isSupabaseConfigured()) {
    return respond(
      request,
      'profileError',
      'Supabase is not configured. Check your .env.local variables.',
      503
    );
  }

  const supabase = await createClient();
  if (!supabase) {
    return respond(request, 'profileError', 'Could not initialize Supabase client.', 503);
  }

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return respond(
      request,
      'profileError',
      'Please sign in first before updating your athlete profile.',
      401
    );
  }

  const { error } = await supabase
    .from('athletes')
    .update({
      full_name: fullName || 'Runner',
      city: city || null,
      bio: bio || null,
    })
    .eq('id', user.id);

  if (error) {
    return respond(request, 'profileError', error.message, 500);
  }

  return respond(request, 'profileSuccess', 'Athlete profile saved successfully.');
}
