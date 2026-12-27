import { GoogleGenAI, Type } from '@google/genai';
import { validateRunSanity } from '@/lib/activity-service';

export interface AiVerificationResult {
  matches: boolean;
  autoVerified: boolean;
  detected_distance_km: number | null;
  detected_duration: string | null;
  detected_date_is_relative?: boolean;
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
      'You are an activity verification referee for a running club called ClubStride.',
      'Inspect the attached running app/watch screenshot (Garmin, Strava, COROS, Polar, Suunto, Apple Watch, Zepp, Nike Run Club, etc.).',
      `The runner submitted: distance_km = ${submittedDistanceKm.toFixed(2)}, duration = "${submittedDurationHMS}" (HH:MM:SS), date = "${submittedDate}".`,
      'Extract the detected distance in kilometers (convert from miles if needed: 1 mi = 1.60934 km), detected moving/elapsed duration (as HH:MM:SS if visible), and determine whether the screenshot matches the submission.',
      'Date check: inspect whether the screenshot displays a full explicit calendar date (e.g., "December 23, 2026" or "23 Dec 2026") OR a relative date label ("Today", "Yesterday", "Hari ini", "Semalam"). Set detected_date_is_relative to true ONLY if a relative date label is used instead of an explicit calendar date.',
      'Tolerance rules: distance must be within 0.1 km of submitted distance_km, and duration must be within 60 seconds (~1 minute) of submitted duration.',
      'If the screenshot is blurry, cropped, missing distance or duration, appears manipulated, uses a relative date label, or does not match within tolerance, set matches to false and briefly explain why in reason.',
      'Return strictly JSON matching the requested schema.',
    ].join('\n');

    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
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
            detected_date_is_relative: { type: Type.BOOLEAN },
            reason: { type: Type.STRING },
          },
          required: [
            'matches',
            'detected_distance_km',
            'detected_duration',
            'detected_date_is_relative',
            'reason',
          ],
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
        detected_date_is_relative: false,
        reason: 'AI returned an empty response — kept pending for manual review.',
      };
    }

    const parsed = JSON.parse(rawText) as {
      matches?: boolean;
      detected_distance_km?: number | null;
      detected_duration?: string | null;
      detected_date_is_relative?: boolean;
      reason?: string;
    };

    const detectedDist =
      typeof parsed.detected_distance_km === 'number' &&
      Number.isFinite(parsed.detected_distance_km)
        ? Number(parsed.detected_distance_km.toFixed(2))
        : null;
    const detectedDurStr = parsed.detected_duration?.trim() || null;
    const detectedDurSeconds = parseFlexibleDurationSeconds(detectedDurStr);
    const detectedDateIsRelative = Boolean(parsed.detected_date_is_relative);

    const distOk =
      detectedDist !== null && Math.abs(detectedDist - submittedDistanceKm) <= 0.1;
    const durOk =
      detectedDurSeconds !== null &&
      Math.abs(detectedDurSeconds - submittedMovingSeconds) <= 60;

    if (detectedDateIsRelative) {
      return {
        matches: false,
        autoVerified: false,
        detected_distance_km: detectedDist,
        detected_duration: detectedDurStr,
        detected_date_is_relative: true,
        reason:
          "Screenshot uses a relative date ('Today' / 'Yesterday'). Please confirm the actual run date or upload a screenshot showing the full calendar date.",
      };
    }

    const autoVerified = Boolean(parsed.matches) && distOk && durOk;

    let finalReason = (parsed.reason ?? '').trim() || 'Checked by Gemini AI.';
    if (parsed.matches && (!distOk || !durOk)) {
      const details: string[] = [];
      if (!distOk) {
        details.push(
          `detected distance (${detectedDist ?? 'unreadable'} km) differs from submitted (${submittedDistanceKm.toFixed(2)} km) by more than 0.1 km`
        );
      }
      if (!durOk) {
        details.push(
          `detected duration (${detectedDurStr ?? 'unreadable'}) differs from submitted (${submittedDurationHMS}) by more than 1 minute`
        );
      }
      finalReason = `Flagged for manual review: ${details.join('; ')}.`;
    }

    return {
      matches: Boolean(parsed.matches),
      autoVerified,
      detected_distance_km: detectedDist,
      detected_duration: detectedDurStr,
      detected_date_is_relative: false,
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
