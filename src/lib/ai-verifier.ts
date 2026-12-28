import { GoogleGenAI, Type } from '@google/genai';
import type { SupabaseClient } from '@supabase/supabase-js';
import { validateRunSanity } from '@/lib/activity-service';

export interface AiVerificationResult {
  matches: boolean;
  autoVerified: boolean;
  detected_distance_km: number | null;
  detected_duration: string | null;
  reason: string;
  skipped?: boolean;
}

export function isImageProofUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  return (
    url.includes('/storage/v1/object/public/activity-proofs/') ||
    /\.(png|jpe?g|webp|gif)(\?.*)?$/i.test(url)
  );
}

const PROOF_BUCKET_MARKER = '/storage/v1/object/public/activity-proofs/';

export function extractStoragePathFromProofUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  const idx = url.indexOf(PROOF_BUCKET_MARKER);
  if (idx === -1) return null;
  const rawPath = url.slice(idx + PROOF_BUCKET_MARKER.length).split('?')[0];
  return rawPath ? decodeURIComponent(rawPath) : null;
}

export async function deleteProofScreenshotFromStorage(
  storageClient: SupabaseClient,
  screenshotUrl: string | null | undefined
): Promise<boolean> {
  const path = extractStoragePathFromProofUrl(screenshotUrl);
  if (!path) return false;
  const { error } = await storageClient.storage.from('activity-proofs').remove([path]);
  if (error) {
    console.error('[ClubStride] Failed to delete proof screenshot:', error.message);
    return false;
  }
  return true;
}

export function extractProofUrls(entry: {
  proof_url?: string | null;
  notes?: string | null;
}): {
  externalProofLink: string | null;
  screenshotUrl: string | null;
  cleanNotes: string;
} {
  const rawProof = entry.proof_url?.trim() || null;
  const isStorageImage = isImageProofUrl(rawProof);
  const externalProofLink = rawProof && !isStorageImage ? rawProof : null;

  const noteLines = (entry.notes ?? '').split('\n');
  const embeddedLine = noteLines.find((l) => l.startsWith('Proof Screenshot: '));
  const embeddedUrl = embeddedLine
    ? embeddedLine.replace('Proof Screenshot: ', '').trim()
    : null;

  const screenshotUrl = isStorageImage ? rawProof : embeddedUrl;
  const cleanNotes = noteLines
    .filter((l) => !l.startsWith('Proof Screenshot: '))
    .join('\n')
    .trim();

  return { externalProofLink, screenshotUrl, cleanNotes };
}

function parseFlexibleDurationSeconds(value: string | null | undefined): number | null {
  if (!value) return null;
  const trimmed = value.trim();

  // HH:MM:SS
  let match = /^(\d{1,3}):([0-5]\d):([0-5]\d)$/.exec(trimmed);
  if (match) {
    return Number(match[1]) * 3600 + Number(match[2]) * 60 + Number(match[3]);
  }

  // MM:SS
  match = /^(\d{1,3}):([0-5]\d)$/.exec(trimmed);
  if (match) {
    return Number(match[1]) * 60 + Number(match[2]);
  }

  return null;
}

function formatHMS(totalSeconds: number): string {
  const safe = Math.max(0, Math.round(totalSeconds));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  return [h, m, s].map((v) => String(v).padStart(2, '0')).join(':');
}

export async function verifyActivityScreenshot(params: {
  imageBuffer: Buffer;
  mimeType: string;
  submittedDistanceKm: number;
  submittedMovingSeconds: number;
  submittedDate: string;
}): Promise<AiVerificationResult> {
  const {
    imageBuffer,
    mimeType,
    submittedDistanceKm,
    submittedMovingSeconds,
    submittedDate,
  } = params;

  const sanityError = validateRunSanity(submittedDistanceKm, submittedMovingSeconds);
  if (sanityError) {
    return {
      matches: false,
      autoVerified: false,
      detected_distance_km: null,
      detected_duration: null,
      reason: `Flagged by sanity check: ${sanityError}`,
    };
  }

  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return {
      matches: false,
      autoVerified: false,
      detected_distance_km: null,
      detected_duration: null,
      skipped: true,
      reason: 'AI auto-verification skipped: GEMINI_API_KEY is not configured yet.',
    };
  }

  const submittedDurationHMS = formatHMS(submittedMovingSeconds);

  try {
    const ai = new GoogleGenAI({ apiKey });

    const prompt = [
      'You are a friendly community running club verifier for ClubStride.',
      'Inspect the attached running app/watch screenshot (Garmin, Strava, COROS, Polar, Suunto, Apple Watch, Zepp, Nike Run Club, etc.).',
      `The runner submitted: distance_km = ${submittedDistanceKm.toFixed(2)}, duration = "${submittedDurationHMS}" (HH:MM:SS), date = "${submittedDate}".`,
      'Extract the detected distance in kilometers (convert from miles if needed: 1 mi = 1.60934 km) and detected moving/elapsed duration (as HH:MM:SS).',
      'Be friendly and practical: allow minor rounding differences (distance within 0.2 km, duration within 2 minutes).',
      'Do NOT reject or flag relative dates like "Today", "Yesterday", "Hari ini", or "Semalam".',
      'Set matches to true whenever you can clearly read valid distance and duration numbers that roughly agree with the submission.',
      'Only set matches to false if the image is unreadable, missing distance/duration data, or clearly contradicts the submitted numbers.',
      'Return strictly JSON matching the requested schema.',
    ].join('\n');

    const response = await ai.models.generateContent({
      model: 'gemini-3.5-flash-lite',
      contents: [
        {
          inlineData: {
            data: imageBuffer.toString('base64'),
            mimeType: mimeType || 'image/jpeg',
          },
        },
        prompt,
      ],
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            matches: { type: Type.BOOLEAN },
            detected_distance_km: { type: Type.NUMBER, nullable: true },
            detected_duration: { type: Type.STRING, nullable: true },
            reason: { type: Type.STRING },
          },
          required: ['matches', 'detected_distance_km', 'detected_duration', 'reason'],
        },
        temperature: 0.1,
      },
    });

    const rawText = response.text?.trim();
    if (!rawText) {
      return {
        matches: false,
        autoVerified: false,
        detected_distance_km: null,
        detected_duration: null,
        reason: 'AI returned an empty response — kept pending for manual review.',
      };
    }

    const parsed = JSON.parse(rawText) as {
      matches?: boolean;
      detected_distance_km?: number | null;
      detected_duration?: string | null;
      reason?: string;
    };

    const detectedDist =
      typeof parsed.detected_distance_km === 'number' &&
      Number.isFinite(parsed.detected_distance_km)
        ? Number(parsed.detected_distance_km.toFixed(2))
        : null;
    const detectedDurStr = parsed.detected_duration?.trim() || null;
    const detectedDurSeconds = parseFlexibleDurationSeconds(detectedDurStr);

    const hasValidDetected =
      detectedDist !== null && detectedDist > 0 && detectedDurSeconds !== null && detectedDurSeconds > 0;

    // Friendly tolerance for minor rounding (0.2 km / 120 seconds)
    const distOk =
      detectedDist !== null && Math.abs(detectedDist - submittedDistanceKm) <= 0.2;
    const durOk =
      detectedDurSeconds !== null &&
      Math.abs(detectedDurSeconds - submittedMovingSeconds) <= 120;

    const autoVerified = hasValidDetected && Boolean(parsed.matches) && distOk && durOk;

    let finalReason = (parsed.reason ?? '').trim() || 'Checked by Gemini AI.';
    if (!hasValidDetected) {
      finalReason =
        'Screenshot is unreadable or missing distance/duration data — kept pending for manual review.';
    } else if (parsed.matches && (!distOk || !durOk)) {
      const details: string[] = [];
      if (!distOk) {
        details.push(
          `detected distance (${detectedDist} km) differs from submitted (${submittedDistanceKm.toFixed(2)} km)`
        );
      }
      if (!durOk) {
        details.push(
          `detected duration (${detectedDurStr}) differs from submitted (${submittedDurationHMS})`
        );
      }
      finalReason = `Kept pending for manual review: ${details.join('; ')}.`;
    }

    return {
      matches: Boolean(parsed.matches),
      autoVerified,
      detected_distance_km: detectedDist,
      detected_duration: detectedDurStr,
      reason: finalReason,
    };
  } catch (err) {
    return {
      matches: false,
      autoVerified: false,
      detected_distance_km: null,
      detected_duration: null,
      reason: `AI verification failed (${
        err instanceof Error ? err.message : 'unknown error'
      }) — kept pending for manual review.`,
    };
  }
}

export async function verifyScreenshotFromUrl(params: {
  screenshotUrl: string;
  submittedDistanceKm: number;
  submittedMovingSeconds: number;
  submittedDate: string;
}): Promise<AiVerificationResult> {
  const { screenshotUrl, submittedDistanceKm, submittedMovingSeconds, submittedDate } = params;
  try {
    const res = await fetch(screenshotUrl, { cache: 'no-store' });
    if (!res.ok) {
      return {
        matches: false,
        autoVerified: false,
        detected_distance_km: null,
        detected_duration: null,
        reason: `Could not download proof screenshot (HTTP ${res.status}) — kept pending for manual review.`,
      };
    }

    const contentType = res.headers.get('content-type')?.split(';')[0]?.trim() || 'image/jpeg';
    const arrayBuffer = await res.arrayBuffer();
    return verifyActivityScreenshot({
      imageBuffer: Buffer.from(arrayBuffer),
      mimeType: contentType,
      submittedDistanceKm,
      submittedMovingSeconds,
      submittedDate,
    });
  } catch (err) {
    return {
      matches: false,
      autoVerified: false,
      detected_distance_km: null,
      detected_duration: null,
      reason: `Could not fetch proof screenshot (${
        err instanceof Error ? err.message : 'network error'
      }) — kept pending for manual review.`,
    };
  }
}
