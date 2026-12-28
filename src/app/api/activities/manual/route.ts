import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { isSupabaseConfigured } from '@/lib/supabase/config';
import { parseDurationToSeconds, formatDistance } from '@/lib/format';
import { incrementMonthlyStats, validateRunSanity } from '@/lib/activity-service';
import { verifyActivityScreenshot } from '@/lib/ai-verifier';

function redirectWith(request: Request, type: 'success' | 'error', text: string) {
  const url = new URL('/log', request.url);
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
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return redirectWith(
      request,
      'error',
      'Please sign in before logging an activity.'
    );
  }

  const formData = await request.formData();
  const distanceRaw = String(formData.get('distanceKm') ?? '').trim();
  const movingTimeRaw = String(formData.get('movingTime') ?? '').trim();
  const elevationRaw = String(formData.get('elevationM') ?? '').trim();
  const activityDate = String(formData.get('activityDate') ?? '').trim();
  const title = String(formData.get('title') ?? '').trim();
  const notes = String(formData.get('notes') ?? '').trim();
  const proofLinkRaw = String(formData.get('proofUrl') ?? '').trim();
  const proofEntry = formData.get('proofFile');

  // Validate optional public activity proof link (Garmin Connect / Strava / COROS / Zepp)
  let normalizedProofLink: string | null = null;
  if (proofLinkRaw) {
    if (!/^https?:\/\//i.test(proofLinkRaw)) {
      return redirectWith(
        request,
        'error',
        'Proof Activity Link must start with http:// or https://.'
      );
    }
    try {
      const parsed = new URL(proofLinkRaw);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        throw new Error('Invalid protocol');
      }
      normalizedProofLink = parsed.toString();
    } catch {
      return redirectWith(
        request,
        'error',
        'Please enter a valid Proof Activity Link URL (starting with http:// or https://).'
      );
    }
  }

  const distanceKm = Number(distanceRaw);
  const movingSeconds = parseDurationToSeconds(movingTimeRaw);

  if (!movingSeconds) {
    return redirectWith(
      request,
      'error',
      'Please enter Moving Time in HH:MM:SS format (for example, 00:48:30).'
    );
  }

  const sanityError = validateRunSanity(distanceKm, movingSeconds);
  if (sanityError) {
    return redirectWith(request, 'error', sanityError);
  }

  const elevationGainM = elevationRaw ? Number(elevationRaw) : 0;
  if (!Number.isFinite(elevationGainM) || elevationGainM < 0) {
    return redirectWith(
      request,
      'error',
      'Elevation gain must be 0 or a positive number.'
    );
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(activityDate)) {
    return redirectWith(request, 'error', 'Please select a valid activity date.');
  }

  const roundedDistance = Number(distanceKm.toFixed(2));
  const roundedSeconds = Math.round(movingSeconds);

  // Prevent duplicate entries with the exact same proof_url
  if (normalizedProofLink) {
    const { data: dupLink } = await supabase
      .from('activity_cache')
      .select('id, verification_status')
      .eq('proof_url', normalizedProofLink)
      .neq('verification_status', 'rejected')
      .maybeSingle();

    if (dupLink) {
      return redirectWith(
        request,
        'error',
        'Duplicate activity link detected: this proof activity link has already been submitted.'
      );
    }
  }

  // Prevent duplicate entries from the same athlete with exact same date, distance, and duration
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
    return redirectWith(
      request,
      'error',
      `Duplicate activity detected: you already logged ${formatDistance(roundedDistance, 2)} km in ${movingTimeRaw} on ${activityDate} (${duplicate.verification_status}).`
    );
  }

  // Read optional proof screenshot into memory FIRST (do not permanently store in Supabase yet!)
  let uploadedScreenshotBuffer: Buffer | null = null;
  let uploadedScreenshotMime = 'image/jpeg';
  let uploadedScreenshotExt = 'jpg';

  if (proofEntry instanceof File && proofEntry.size > 0) {
    if (proofEntry.size > 10 * 1024 * 1024) {
      return redirectWith(request, 'error', 'Proof image must be smaller than 10 MB.');
    }

    const ext = proofEntry.name.split('.').pop()?.toLowerCase() || 'jpg';
    uploadedScreenshotExt = /^[a-z0-9]{2,5}$/.test(ext) ? ext : 'jpg';
    const arrayBuffer = await proofEntry.arrayBuffer();
    uploadedScreenshotBuffer = Buffer.from(arrayBuffer);
    uploadedScreenshotMime = proofEntry.type || 'image/jpeg';
  }

  // Run Gemini AI auto-verification in memory (zero permanent storage if auto-verified!).
  // If the user only provided a proof_url link (no screenshot), skip AI vision and keep pending.
  let verificationStatus: 'pending' | 'verified' = 'pending';
  let verificationNote: string | null = null;

  if (uploadedScreenshotBuffer) {
    const aiResult = await verifyActivityScreenshot({
      imageBuffer: uploadedScreenshotBuffer,
      mimeType: uploadedScreenshotMime,
      submittedDistanceKm: roundedDistance,
      submittedMovingSeconds: roundedSeconds,
      submittedDate: activityDate,
    });

    if (aiResult.autoVerified) {
      verificationStatus = 'verified';
      verificationNote = `AI Verified & proof deleted to save storage: ${aiResult.reason}`;
    } else {
      verificationStatus = 'pending';
      verificationNote = aiResult.reason;
    }
  } else if (normalizedProofLink) {
    verificationNote = 'External proof link provided — pending manual admin verification.';
  } else {
    verificationNote = 'No proof screenshot attached — pending manual review.';
  }

  // ONLY upload screenshot to Supabase Storage if activity remains 'pending' for manual admin review
  let storedScreenshotUrl: string | null = null;
  if (verificationStatus === 'pending' && uploadedScreenshotBuffer) {
    const storageClient = createAdminClient() ?? supabase;
    const storagePath = `${user.id}/${Date.now()}.${uploadedScreenshotExt}`;

    const { error: uploadError } = await storageClient.storage
      .from('activity-proofs')
      .upload(storagePath, uploadedScreenshotBuffer, {
        contentType: uploadedScreenshotMime,
        upsert: true,
      });

    if (uploadError) {
      return redirectWith(
        request,
        'error',
        `Proof image upload failed: ${uploadError.message}`
      );
    }

    const { data: publicUrlData } = storageClient.storage
      .from('activity-proofs')
      .getPublicUrl(storagePath);
    storedScreenshotUrl = publicUrlData.publicUrl;
  }

  // For auto-verified entries with no external proof link, proof_url stays null.
  const finalProofUrl = normalizedProofLink ?? storedScreenshotUrl;

  const { error: insertError } = await supabase.from('activity_cache').insert({
    athlete_id: user.id,
    source: 'manual',
    title: title || `Run · ${formatDistance(roundedDistance, 1)} km`,
    distance_km: roundedDistance,
    moving_seconds: roundedSeconds,
    elevation_gain_m: Number(Math.max(0, elevationGainM).toFixed(1)),
    activity_date: activityDate,
    proof_url: finalProofUrl,
    external_id: `manual-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    notes:
      normalizedProofLink && storedScreenshotUrl
        ? [notes, `Proof Screenshot: ${storedScreenshotUrl}`].filter(Boolean).join('\n')
        : notes || null,
    verification_status: verificationStatus,
    verification_note: verificationNote,
    ...(verificationStatus === 'verified' ? { reviewed_at: new Date().toISOString() } : {}),
  });

  if (insertError) {
    if (
      insertError.message.includes('verification_status') ||
      insertError.message.includes('verification_note')
    ) {
      return redirectWith(
        request,
        'error',
        'Missing verification columns in Supabase. Please run supabase/migrations/20261226_activity_verification.sql in Supabase SQL Editor.'
      );
    }
    return redirectWith(request, 'error', insertError.message);
  }

  if (verificationStatus === 'verified') {
    await incrementMonthlyStats(createAdminClient() ?? supabase, {
      athleteId: user.id,
      distanceKm: roundedDistance,
      movingSeconds: roundedSeconds,
      elevationGainM,
      activityDate,
    });

    return redirectWith(
      request,
      'success',
      `Verified by Gemini AI! Logged ${formatDistance(roundedDistance, 2)} km in ${movingTimeRaw} — screenshot was not stored to save space.`
    );
  }

  await supabase
    .from('athletes')
    .update({ last_synced_at: new Date().toISOString() })
    .eq('id', user.id);

  return redirectWith(
    request,
    'success',
    `Submitted ${formatDistance(roundedDistance, 2)} km in ${movingTimeRaw} as Pending verification.${
      verificationNote ? ` Note: ${verificationNote}` : ''
    }`
  );
}
