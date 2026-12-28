import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { isSupabaseConfigured } from '@/lib/supabase/config';
import { incrementMonthlyStats, validateRunSanity } from '@/lib/activity-service';
import { formatDistance, parseDurationToSeconds } from '@/lib/format';

interface BatchRunInput {
  id?: string;
  title?: string | null;
  run_date?: string | null;
  distance_km?: number | string | null;
  moving_time_hms?: string | null;
  elevation_gain_m?: number | string | null;
  avg_pace?: string | null;
  notes?: string | null;
}

interface BatchRunResult {
  id?: string;
  index: number;
  ok: boolean;
  title: string;
  status?: 'verified' | 'pending';
  error?: string;
}

const MAX_BATCH_SIZE = 5;

export async function POST(request: Request) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { error: 'Supabase is not configured. Check your environment variables.' },
      { status: 503 }
    );
  }

  const supabase = await createClient();
  if (!supabase) {
    return NextResponse.json(
      { error: 'Could not initialize Supabase client.' },
      { status: 503 }
    );
  }

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return NextResponse.json(
      { error: 'Please sign in before saving runs.' },
      { status: 401 }
    );
  }

  const body = (await request.json().catch(() => ({}))) as { runs?: BatchRunInput[] };
  const runs = Array.isArray(body.runs) ? body.runs : [];

  if (runs.length === 0) {
    return NextResponse.json({ error: 'No runs provided to save.' }, { status: 400 });
  }

  if (runs.length > MAX_BATCH_SIZE) {
    return NextResponse.json(
      { error: `Maximum ${MAX_BATCH_SIZE} runs can be saved per batch.` },
      { status: 400 }
    );
  }

  const statsClient = createAdminClient() ?? supabase;
  const results: BatchRunResult[] = [];
  let savedCount = 0;

  for (let i = 0; i < runs.length; i += 1) {
    const raw = runs[i];
    const distanceKm = Number(raw.distance_km);
    const movingTimeStr = String(raw.moving_time_hms ?? '').trim();
    const movingSeconds = parseDurationToSeconds(movingTimeStr);
    const activityDate = String(raw.run_date ?? '').trim();
    const elevRaw = raw.elevation_gain_m;
    const elevationGainM =
      elevRaw !== null && elevRaw !== undefined && String(elevRaw).trim() !== ''
        ? Number(elevRaw)
        : 0;
    const runTitle =
      String(raw.title ?? '').trim() ||
      (Number.isFinite(distanceKm) && distanceKm > 0
        ? `Run · ${formatDistance(distanceKm, 1)} km`
        : `Run #${i + 1}`);

    if (!Number.isFinite(distanceKm) || distanceKm <= 0) {
      results.push({
        id: raw.id,
        index: i,
        ok: false,
        title: runTitle,
        error: 'Distance must be greater than 0 km.',
      });
      continue;
    }

    if (!movingSeconds) {
      results.push({
        id: raw.id,
        index: i,
        ok: false,
        title: runTitle,
        error: 'Moving time must be in HH:MM:SS format (e.g., 00:45:30).',
      });
      continue;
    }

    const sanityError = validateRunSanity(distanceKm, movingSeconds);
    if (sanityError) {
      results.push({
        id: raw.id,
        index: i,
        ok: false,
        title: runTitle,
        error: sanityError,
      });
      continue;
    }

    if (!/^\d{4}-\d{2}-\d{2}$/.test(activityDate)) {
      results.push({
        id: raw.id,
        index: i,
        ok: false,
        title: runTitle,
        error: 'Please enter a valid date (YYYY-MM-DD).',
      });
      continue;
    }

    if (!Number.isFinite(elevationGainM) || elevationGainM < 0) {
      results.push({
        id: raw.id,
        index: i,
        ok: false,
        title: runTitle,
        error: 'Elevation gain must be 0 or a positive number.',
      });
      continue;
    }

    const roundedDistance = Number(distanceKm.toFixed(2));
    const roundedSeconds = Math.round(movingSeconds);
    const safeElevation = Number(Math.max(0, elevationGainM).toFixed(1));

    // Check duplicate non-rejected entry for same athlete/date/distance/duration
    const { data: duplicate } = await supabase
      .from('activity_cache')
      .select('id, verification_status')
      .eq('athlete_id', user.id)
      .eq('activity_date', activityDate)
      .eq('distance_km', roundedDistance)
      .eq('moving_seconds', roundedSeconds)
      .neq('verification_status', 'rejected')
      .maybeSingle();

    if (duplicate) {
      results.push({
        id: raw.id,
        index: i,
        ok: false,
        title: runTitle,
        error: `Duplicate run: ${formatDistance(roundedDistance, 2)} km in ${movingTimeStr} on ${activityDate} already exists (${duplicate.verification_status}).`,
      });
      continue;
    }

    const noteParts = [
      raw.notes ? String(raw.notes).trim() : '',
      raw.avg_pace ? `Avg Pace: ${String(raw.avg_pace).trim()}` : '',
    ].filter(Boolean);

    const { error: insertError } = await supabase.from('activity_cache').insert({
      athlete_id: user.id,
      source: 'manual',
      title: runTitle,
      distance_km: roundedDistance,
      moving_seconds: roundedSeconds,
      elevation_gain_m: safeElevation,
      activity_date: activityDate,
      proof_url: null, // Screenshots are never stored in Supabase Storage
      external_id: `batch-ss-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 7)}`,
      notes: noteParts.length > 0 ? noteParts.join(' · ') : null,
      verification_status: 'verified',
      verification_note: 'AI Verified (batch screenshot) — image discarded to save storage.',
      reviewed_at: new Date().toISOString(),
    });

    if (insertError) {
      results.push({
        id: raw.id,
        index: i,
        ok: false,
        title: runTitle,
        error: insertError.message,
      });
      continue;
    }

    try {
      await incrementMonthlyStats(statsClient, {
        athleteId: user.id,
        distanceKm: roundedDistance,
        movingSeconds: roundedSeconds,
        elevationGainM: safeElevation,
        activityDate,
      });
    } catch (statsErr) {
      console.error('[ClubStride] Batch stats update failed:', statsErr);
    }

    savedCount += 1;
    results.push({
      id: raw.id,
      index: i,
      ok: true,
      title: runTitle,
      status: 'verified',
    });
  }

  const failedCount = runs.length - savedCount;
  return NextResponse.json(
    {
      success: savedCount > 0,
      savedCount,
      failedCount,
      total: runs.length,
      results,
    },
    { status: savedCount > 0 ? 200 : 400 }
  );
}
