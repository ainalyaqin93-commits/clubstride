import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { isSupabaseConfigured } from '@/lib/supabase/config';
import { incrementMonthlyStats } from '@/lib/activity-service';
import {
  deleteProofScreenshotFromStorage,
  extractProofUrls,
  verifyScreenshotFromUrl,
} from '@/lib/ai-verifier';
import { formatDistance } from '@/lib/format';

function isFormRequest(request: Request): boolean {
  const ct = request.headers.get('content-type') ?? '';
  return (
    ct.includes('application/x-www-form-urlencoded') || ct.includes('multipart/form-data')
  );
}

function respond(
  request: Request,
  isForm: boolean,
  status: number,
  payload: { ok: boolean; message: string; data?: Record<string, unknown> }
) {
  if (!isForm) {
    return NextResponse.json(
      payload.ok ? { success: true, message: payload.message, ...payload.data } : { error: payload.message, status },
      { status }
    );
  }
  const url = new URL('/admin/verify', request.url);
  url.searchParams.set(payload.ok ? 'success' : 'error', payload.message);
  return NextResponse.redirect(url, 303);
}

export async function POST(request: Request) {
  const isForm = isFormRequest(request);

  if (!isSupabaseConfigured()) {
    return respond(request, isForm, 503, {
      ok: false,
      message: 'Supabase is not configured. Check your .env.local variables.',
    });
  }

  const supabase = await createClient();
  if (!supabase) {
    return respond(request, isForm, 503, {
      ok: false,
      message: 'Could not initialize Supabase client.',
    });
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return respond(request, isForm, 401, {
      ok: false,
      message: 'Please sign in before running AI auto-verification.',
    });
  }

  let activityId = '';
  if (isForm) {
    const fd = await request.formData();
    activityId = String(fd.get('activityId') ?? '').trim();
  } else {
    const body = (await request.json().catch(() => ({}))) as { activityId?: string };
    activityId = String(body.activityId ?? '').trim();
  }

  if (!activityId) {
    return respond(request, isForm, 400, {
      ok: false,
      message: 'Missing activityId parameter.',
    });
  }

  const admin = createAdminClient();
  if (!admin) {
    return respond(request, isForm, 503, {
      ok: false,
      message: 'SUPABASE_SERVICE_ROLE_KEY is missing in .env.local.',
    });
  }

  const { data: activity, error: fetchError } = await admin
    .from('activity_cache')
    .select('*')
    .eq('id', activityId)
    .maybeSingle();

  if (fetchError || !activity) {
    return respond(request, isForm, 404, {
      ok: false,
      message: fetchError?.message || 'Activity not found.',
    });
  }

  const { screenshotUrl, externalProofLink } = extractProofUrls(activity);

  if (!screenshotUrl) {
    const note = externalProofLink
      ? 'No screenshot attached — external proof link requires manual admin verification.'
      : 'No screenshot attached — kept pending for manual verification.';

    await admin
      .from('activity_cache')
      .update({ verification_note: note })
      .eq('id', activity.id);

    return respond(request, isForm, 200, {
      ok: true,
      message: note,
      data: { status: activity.verification_status, skipped: true },
    });
  }

  const aiResult = await verifyScreenshotFromUrl({
    screenshotUrl,
    submittedDistanceKm: Number(activity.distance_km),
    submittedMovingSeconds: Number(activity.moving_seconds),
    submittedDate: activity.activity_date,
  });

  if (aiResult.autoVerified && activity.verification_status === 'pending') {
    const deleted = await deleteProofScreenshotFromStorage(admin, screenshotUrl);
    const { externalProofLink, cleanNotes } = extractProofUrls(activity);

    const { error: updateErr } = await admin
      .from('activity_cache')
      .update({
        verification_status: 'verified',
        verification_note: deleted
          ? `AI Verified & proof deleted to save storage: ${aiResult.reason}`
          : `AI Verified: ${aiResult.reason}`,
        proof_url: externalProofLink,
        notes: cleanNotes || null,
        reviewed_at: new Date().toISOString(),
      })
      .eq('id', activity.id);

    if (updateErr) {
      return respond(request, isForm, 500, {
        ok: false,
        message: updateErr.message,
      });
    }

    await incrementMonthlyStats(admin, {
      athleteId: activity.athlete_id,
      distanceKm: Number(activity.distance_km),
      movingSeconds: Number(activity.moving_seconds),
      elevationGainM: Number(activity.elevation_gain_m ?? 0),
      activityDate: activity.activity_date,
    });

    return respond(request, isForm, 200, {
      ok: true,
      message: `AI auto-verified ${formatDistance(Number(activity.distance_km), 2)} km run${
        deleted ? ' (proof screenshot deleted to save storage)' : ''
      }: ${aiResult.reason}`,
      data: { status: 'verified', proofDeleted: deleted, aiResult },
    });
  }

  // Keep pending and save AI's reason in verification_note
  await admin
    .from('activity_cache')
    .update({ verification_note: aiResult.reason })
    .eq('id', activity.id);

  return respond(request, isForm, 200, {
    ok: true,
    message: `Kept pending for manual review. AI note: ${aiResult.reason}`,
    data: { status: activity.verification_status, aiResult },
  });
}
