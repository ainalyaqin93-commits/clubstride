import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { recordActivityAndUpdateStats } from '@/lib/activity-service';

interface IntervalsActivity {
  id: string | number;
  name?: string;
  type?: string;
  start_date_local?: string;
  distance?: number; // meters
  moving_time?: number; // seconds
  total_elevation_gain?: number; // meters
}

function prefersHtmlRedirect(request: Request): boolean {
  const accept = request.headers.get('accept') ?? '';
  const contentType = request.headers.get('content-type') ?? '';
  if (contentType.includes('application/json')) return false;
  if (contentType.includes('application/x-www-form-urlencoded') || contentType.includes('multipart/form-data')) {
    return true;
  }
  return accept.includes('text/html');
}

function respond(
  request: Request,
  isForm: boolean,
  status: number,
  ok: boolean,
  message: string,
  extra?: Record<string, unknown>
) {
  if (!isForm) {
    return NextResponse.json(
      ok ? { success: true, message, ...extra } : { error: message, status },
      { status }
    );
  }
  const url = new URL('/settings', request.url);
  if (ok) {
    url.searchParams.set('intervalsSuccess', message);
  } else {
    url.searchParams.set('intervalsError', `HTTP ${status}: ${message}`);
  }
  return NextResponse.redirect(url, 303);
}

export async function POST(request: Request) {
  const isForm = prefersHtmlRedirect(request);

  const supabase = await createClient();
  if (!supabase) {
    return respond(
      request,
      isForm,
      503,
      false,
      'Supabase is not configured. Check your .env.local variables.'
    );
  }

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return respond(
      request,
      isForm,
      401,
      false,
      'Please sign in before syncing with Intervals.icu.'
    );
  }

  const { data: athlete, error: athleteError } = await supabase
    .from('athletes')
    .select('intervals_athlete_id, intervals_api_key')
    .eq('id', user.id)
    .maybeSingle();

  if (athleteError || !athlete) {
    return respond(
      request,
      isForm,
      404,
      false,
      'Athlete profile not found. Please sign in again or save your profile settings first.'
    );
  }

  const athleteId = athlete.intervals_athlete_id?.trim();
  const apiKey = athlete.intervals_api_key?.trim();

  if (!athleteId || !apiKey) {
    return respond(
      request,
      isForm,
      400,
      false,
      'Intervals.icu Athlete ID and API Key are required. Save them first and try again.'
    );
  }

  // Fetch last 30 days of activities from Intervals.icu
  const newest = new Date();
  const oldest = new Date();
  oldest.setDate(oldest.getDate() - 30);

  const oldestStr = oldest.toISOString().slice(0, 10);
  const newestStr = newest.toISOString().slice(0, 10);

  const endpoint = `https://intervals.icu/api/v1/athlete/${encodeURIComponent(
    athleteId
  )}/activities?oldest=${oldestStr}&newest=${newestStr}`;

  const basicAuth = Buffer.from(`API_KEY:${apiKey}`).toString('base64');

  try {
    const response = await fetch(endpoint, {
      headers: {
        Authorization: `Basic ${basicAuth}`,
        Accept: 'application/json',
      },
      cache: 'no-store',
    });

    if (!response.ok) {
      return respond(
        request,
        isForm,
        502,
        false,
        `Intervals.icu responded with HTTP ${response.status}. Double-check your Athlete ID and API Key.`
      );
    }

    const activities = (await response.json()) as IntervalsActivity[];
    const runningActivities = activities.filter((a) => {
      const type = (a.type ?? '').toLowerCase();
      return type.includes('run') && (a.distance ?? 0) > 0;
    });

    let imported = 0;
    for (const act of runningActivities) {
      const distanceKm = Number(((act.distance ?? 0) / 1000).toFixed(2));
      const movingSeconds = Math.max(60, Math.round(act.moving_time ?? 0));
      const elevationGainM = Number(Math.max(0, act.total_elevation_gain ?? 0).toFixed(1));
      const activityDate = (act.start_date_local ?? new Date().toISOString()).slice(0, 10);

      try {
        await recordActivityAndUpdateStats(supabase, {
          athleteId: user.id,
          source: 'intervals',
          title: act.name || 'Intervals.icu Run',
          distanceKm,
          movingSeconds,
          elevationGainM,
          activityDate,
          externalId: String(act.id),
        });
        imported += 1;
      } catch {
        // Skip duplicates already in activity_cache
      }
    }

    // Even if 0 new runs were found, refresh last_synced_at
    await supabase
      .from('athletes')
      .update({ last_synced_at: new Date().toISOString() })
      .eq('id', user.id);

    const msg =
      imported > 0
        ? `Synced ${imported} new run${imported === 1 ? '' : 's'} from Intervals.icu.`
        : `Connected successfully. All ${runningActivities.length} recent runs are already up to date.`;

    return respond(request, isForm, 200, true, msg, {
      checked: runningActivities.length,
      imported,
    });
  } catch (err) {
    return respond(
      request,
      isForm,
      502,
      false,
      err instanceof Error
        ? `Sync failed: ${err.message}`
        : 'Unable to reach Intervals.icu right now.'
    );
  }
}
