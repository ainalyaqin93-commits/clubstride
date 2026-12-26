import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { isSupabaseConfigured } from '@/lib/supabase/config';

function respond(
  request: Request,
  isJson: boolean,
  status: number,
  type: 'intervalsSuccess' | 'intervalsError',
  message: string
) {
  if (isJson) {
    return NextResponse.json(
      type === 'intervalsSuccess' ? { success: true, message } : { error: message, status },
      { status }
    );
  }
  const url = new URL('/settings', request.url);
  url.searchParams.set(type, type === 'intervalsError' ? `HTTP ${status}: ${message}` : message);
  return NextResponse.redirect(url, 303);
}

export async function POST(request: Request) {
  const contentType = request.headers.get('content-type') ?? '';
  const isJson = contentType.includes('application/json');

  let intervalsId = '';
  let intervalsKey = '';

  if (isJson) {
    const body = (await request.json().catch(() => ({}))) as {
      intervalsAthleteId?: string;
      intervalsApiKey?: string;
    };
    intervalsId = String(body.intervalsAthleteId ?? '').trim();
    intervalsKey = String(body.intervalsApiKey ?? '').trim();
  } else {
    const formData = await request.formData();
    intervalsId = String(formData.get('intervalsAthleteId') ?? '').trim();
    intervalsKey = String(formData.get('intervalsApiKey') ?? '').trim();
  }

  if (!isSupabaseConfigured()) {
    return respond(
      request,
      isJson,
      503,
      'intervalsError',
      'Supabase is not configured. Check your .env.local variables.'
    );
  }

  const supabase = await createClient();
  if (!supabase) {
    return respond(request, isJson, 503, 'intervalsError', 'Could not initialize Supabase client.');
  }

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return respond(
      request,
      isJson,
      401,
      'intervalsError',
      'Please sign in first before saving your Intervals.icu credentials.'
    );
  }

  const { error } = await supabase
    .from('athletes')
    .update({
      intervals_athlete_id: intervalsId || null,
      intervals_api_key: intervalsKey || null,
    })
    .eq('id', user.id);

  if (error) {
    return respond(request, isJson, 500, 'intervalsError', error.message);
  }

  return respond(
    request,
    isJson,
    200,
    'intervalsSuccess',
    intervalsId && intervalsKey
      ? 'Intervals.icu credentials saved! Click "Sync Now" to pull recent runs.'
      : 'Intervals.icu credentials cleared.'
  );
}
