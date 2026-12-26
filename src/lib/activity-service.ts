import type { SupabaseClient } from '@supabase/supabase-js';
import type { ActivitySource, VerificationStatus } from '@/types/database';

export interface LogActivityPayload {
  athleteId: string;
  source: ActivitySource;
  title?: string;
  distanceKm: number;
  movingSeconds: number;
  elevationGainM?: number;
  activityDate: string; // YYYY-MM-DD
  proofUrl?: string | null;
  externalId?: string | null;
  notes?: string | null;
  verificationStatus?: VerificationStatus;
}

export function validateRunSanity(
  distanceKm: number,
  movingSeconds: number
): string | null {
  if (!Number.isFinite(distanceKm) || distanceKm <= 0) {
    return 'Distance must be a positive number greater than 0 km.';
  }
  if (distanceKm > 100) {
    return `Single run distance (${distanceKm.toFixed(2)} km) exceeds the 100 km maximum limit.`;
  }
  if (!Number.isFinite(movingSeconds) || movingSeconds <= 0) {
    return 'Moving time must be greater than 00:00:00.';
  }

  const secondsPerKm = movingSeconds / distanceKm;
  // Faster than 2:30 /km (150 sec/km)
  if (secondsPerKm < 150) {
    const mins = Math.floor(secondsPerKm / 60);
    const secs = Math.round(secondsPerKm % 60);
    return `Pace (${mins}:${String(secs).padStart(2, '0')} /km) is faster than the allowed limit of 2:30 /km. Please check your distance and moving time.`;
  }
  // Slower than 20:00 /km (1200 sec/km)
  if (secondsPerKm > 1200) {
    const mins = Math.floor(secondsPerKm / 60);
    const secs = Math.round(secondsPerKm % 60);
    return `Pace (${mins}:${String(secs).padStart(2, '0')} /km) is slower than the allowed limit of 20:00 /km. Please check your distance and moving time.`;
  }

  return null;
}

export async function incrementMonthlyStats(
  supabase: SupabaseClient,
  params: {
    athleteId: string;
    distanceKm: number;
    movingSeconds: number;
    elevationGainM?: number;
    activityDate: string;
  }
) {
  const { athleteId, distanceKm, movingSeconds, elevationGainM = 0, activityDate } = params;
  const parsedDate = new Date(`${activityDate}T00:00:00Z`);
  const year = parsedDate.getUTCFullYear();
  const month = parsedDate.getUTCMonth() + 1;

  const { data: existing, error: readError } = await supabase
    .from('monthly_stats')
    .select('id, total_distance_km, total_moving_seconds, total_elevation_m, run_count')
    .eq('athlete_id', athleteId)
    .eq('year', year)
    .eq('month', month)
    .maybeSingle();

  if (readError) {
    throw new Error(readError.message);
  }

  if (existing) {
    const { error: updateError } = await supabase
      .from('monthly_stats')
      .update({
        total_distance_km: Number((Number(existing.total_distance_km) + distanceKm).toFixed(2)),
        total_moving_seconds: Number(existing.total_moving_seconds) + Math.round(movingSeconds),
        total_elevation_m: Number(
          (Number(existing.total_elevation_m) + Math.max(0, elevationGainM)).toFixed(1)
        ),
        run_count: Number(existing.run_count) + 1,
        updated_at: new Date().toISOString(),
      })
      .eq('id', existing.id);

    if (updateError) throw new Error(updateError.message);
  } else {
    const { error: createStatsError } = await supabase.from('monthly_stats').insert({
      athlete_id: athleteId,
      year,
      month,
      total_distance_km: Number(distanceKm.toFixed(2)),
      total_moving_seconds: Math.round(movingSeconds),
      total_elevation_m: Number(Math.max(0, elevationGainM).toFixed(1)),
      run_count: 1,
      updated_at: new Date().toISOString(),
    });

    if (createStatsError) throw new Error(createStatsError.message);
  }

  const { data: athleteRow } = await supabase
    .from('athletes')
    .select('last_activity_date')
    .eq('id', athleteId)
    .maybeSingle();

  const shouldUpdateDate =
    !athleteRow?.last_activity_date || activityDate >= athleteRow.last_activity_date;

  const { error: athleteUpdateError } = await supabase
    .from('athletes')
    .update({
      last_synced_at: new Date().toISOString(),
      ...(shouldUpdateDate ? { last_activity_date: activityDate } : {}),
    })
    .eq('id', athleteId);

  if (athleteUpdateError) {
    throw new Error(athleteUpdateError.message);
  }
}

export async function recordActivityAndUpdateStats(
  supabase: SupabaseClient,
  payload: LogActivityPayload
) {
  const {
    athleteId,
    source,
    title,
    distanceKm,
    movingSeconds,
    elevationGainM = 0,
    activityDate,
    proofUrl = null,
    externalId = null,
    notes = null,
    verificationStatus = source === 'manual' ? 'pending' : 'verified',
  } = payload;

  const sanityError = validateRunSanity(distanceKm, movingSeconds);
  if (sanityError) {
    throw new Error(sanityError);
  }

  const { error: insertError } = await supabase.from('activity_cache').insert({
    athlete_id: athleteId,
    source,
    title: title || `${source === 'manual' ? 'Logged' : source.toUpperCase()} Run`,
    distance_km: Number(distanceKm.toFixed(2)),
    moving_seconds: Math.round(movingSeconds),
    elevation_gain_m: Number(Math.max(0, elevationGainM).toFixed(1)),
    activity_date: activityDate,
    proof_url: proofUrl,
    external_id: externalId ?? `${source}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    notes,
    verification_status: verificationStatus,
  });

  if (insertError) {
    throw new Error(insertError.message);
  }

  // Only verified runs increment official monthly_stats immediately.
  // Pending manual runs are added to monthly_stats when approved on /admin/verify.
  if (verificationStatus === 'verified') {
    await incrementMonthlyStats(supabase, {
      athleteId,
      distanceKm,
      movingSeconds,
      elevationGainM,
      activityDate,
    });
  } else {
    // Still refresh last_synced_at so the athlete shows recent logging activity.
    await supabase
      .from('athletes')
      .update({ last_synced_at: new Date().toISOString() })
      .eq('id', athleteId);
  }
}
