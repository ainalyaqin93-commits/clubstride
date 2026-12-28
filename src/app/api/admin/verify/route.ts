import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { isSupabaseConfigured } from '@/lib/supabase/config';
import { incrementMonthlyStats } from '@/lib/activity-service';
import {
  deleteProofScreenshotFromStorage,
  extractProofUrls,
} from '@/lib/ai-verifier';
import { formatDistance } from '@/lib/format';

function redirectWith(request: Request, type: 'success' | 'error', text: string) {
  const url = new URL('/admin/verify', request.url);
  url.searchParams.set(type, text);
  return NextResponse.redirect(url, 303);
}

export async function POST(request: Request) {
  if (!isSupabaseConfigured()) {
    return redirectWith(
      request,
      'error',
      'Supabase is not configured. Check your .env.local variables.'
    );
  }

  const supabase = await createClient();
  if (!supabase) {
    return redirectWith(request, 'error', 'Could not initialize Supabase client.');
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.redirect(
      new URL('/login?error=Please+sign+in+to+review+pending+activities.', request.url),
      303
    );
  }

  const admin = createAdminClient();
  if (!admin) {
    return redirectWith(
      request,
      'error',
      'SUPABASE_SERVICE_ROLE_KEY is missing in .env.local.'
    );
  }

  const formData = await request.formData();
  const activityId = String(formData.get('activityId') ?? '').trim();
  const action = String(formData.get('action') ?? '').trim();

  if (!activityId || (action !== 'approve' && action !== 'reject')) {
    return redirectWith(request, 'error', 'Invalid verification action.');
  }

  const { data: activity, error: fetchError } = await admin
    .from('activity_cache')
    .select('*')
    .eq('id', activityId)
    .maybeSingle();

  if (fetchError || !activity) {
    return redirectWith(
      request,
      'error',
      fetchError?.message || 'Activity not found.'
    );
  }

  if (activity.verification_status !== 'pending') {
    return redirectWith(
      request,
      'error',
      `This activity has already been marked as ${activity.verification_status}.`
    );
  }

  const nextStatus = action === 'approve' ? 'verified' : 'rejected';
  const { externalProofLink, screenshotUrl, cleanNotes } = extractProofUrls(activity);
  const deleted = screenshotUrl
    ? await deleteProofScreenshotFromStorage(admin, screenshotUrl)
    : false;

  const noteSummary =
    nextStatus === 'verified'
      ? deleted
        ? 'Verified & proof deleted to save storage.'
        : 'Manually verified by admin.'
      : deleted
        ? 'Rejected & proof deleted to save storage.'
        : 'Rejected by admin.';

  const { error: updateError } = await admin
    .from('activity_cache')
    .update({
      verification_status: nextStatus,
      verification_note: noteSummary,
      proof_url: externalProofLink,
      notes: cleanNotes || null,
      reviewed_at: new Date().toISOString(),
    })
    .eq('id', activityId);

  if (updateError) {
    return redirectWith(request, 'error', updateError.message);
  }

  if (nextStatus === 'verified') {
    try {
      await incrementMonthlyStats(admin, {
        athleteId: activity.athlete_id,
        distanceKm: Number(activity.distance_km),
        movingSeconds: Number(activity.moving_seconds),
        elevationGainM: Number(activity.elevation_gain_m ?? 0),
        activityDate: activity.activity_date,
      });
    } catch (err) {
      return redirectWith(
        request,
        'error',
        `Activity marked verified, but updating monthly_stats failed: ${
          err instanceof Error ? err.message : 'unknown error'
        }`
      );
    }

    return redirectWith(
      request,
      'success',
      `Approved ${formatDistance(Number(activity.distance_km), 2)} km run${
        deleted ? ' — proof screenshot deleted to save storage.' : ' — now counted in official leaderboards.'
      }`
    );
  }

  return redirectWith(
    request,
    'success',
    `Rejected ${formatDistance(Number(activity.distance_km), 2)} km run${
      deleted ? ' — proof screenshot deleted to save storage.' : ' — excluded from official leaderboards.'
    }`
  );
}
