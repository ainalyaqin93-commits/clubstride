import { NextResponse } from 'next/server';
import { GoogleGenAI, Type } from '@google/genai';
import { validateRunSanity } from '@/lib/activity-service';

function getKualaLumpurDate(offsetDays = 0): string {
  const date = new Date(Date.now() + offsetDays * 24 * 60 * 60 * 1000);
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kuala_Lumpur',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

function formatHMS(totalSeconds: number): string {
  const safe = Math.max(0, Math.round(totalSeconds));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  return [h, m, s].map((v) => String(v).padStart(2, '0')).join(':');
}

export async function POST(request: Request) {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return NextResponse.json(
      {
        error: 'GEMINI_API_KEY is not configured yet. You can still enter your run details manually.',
      },
      { status: 503 }
    );
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json(
      { error: 'Please upload a screenshot image using multipart/form-data.' },
      { status: 400 }
    );
  }

  const fileEntry =
    formData.get('file') ?? formData.get('proofFile') ?? formData.get('image');

  if (!(fileEntry instanceof File) || fileEntry.size === 0) {
    return NextResponse.json({ error: 'No screenshot image provided.' }, { status: 400 });
  }

  if (fileEntry.size > 10 * 1024 * 1024) {
    return NextResponse.json(
      { error: 'Screenshot image must be smaller than 10 MB.' },
      { status: 400 }
    );
  }

  const todayMY = getKualaLumpurDate(0);
  const yesterdayMY = getKualaLumpurDate(-1);

  const arrayBuffer = await fileEntry.arrayBuffer();
  const base64 = Buffer.from(arrayBuffer).toString('base64');
  const mimeType = fileEntry.type || 'image/jpeg';

  try {
    const ai = new GoogleGenAI({ apiKey });

    const prompt = [
      'You are a friendly running club assistant for ClubStride.',
      'Extract running activity data from this screenshot (Garmin, Strava, COROS, Polar, Suunto, Apple Watch, Zepp, Nike Run Club, etc.).',
      `Today's date in Asia/Kuala_Lumpur timezone is ${todayMY}. Yesterday's date is ${yesterdayMY}.`,
      'Rules:',
      '- distance_km: Distance in kilometers (convert from miles if needed: 1 mi = 1.60934 km). Null if unreadable.',
      '- duration_minutes: Total moving/elapsed duration in WHOLE minutes (e.g., for 45:30 return 45; for 1:05:12 return 65). Null if unreadable.',
      '- duration_seconds: Remaining seconds component (0-59; e.g., for 45:30 return 30; for 1:05:12 return 12). Null if unreadable.',
      '- avg_pace: Average pace string as shown (e.g., "5:45 /km"). Null if not visible.',
      '- elevation_gain_m: Elevation gain in meters if visible (convert ft to m if needed). Null if not visible.',
      `- run_date: Explicit calendar date formatted as YYYY-MM-DD. If the screenshot says "Today" or "Hari ini", use "${todayMY}". If it says "Yesterday" or "Semalam", use "${yesterdayMY}". If no date is visible, use "${todayMY}".`,
      '- title: Activity title if visible (e.g., "Morning Run"), otherwise null.',
      '- math_consistent: true if distance, duration, and pace roughly agree (allow minor rounding differences).',
      '- notes: Short 1-sentence summary of what you read (or why the image was unreadable).',
      'Return strictly JSON matching the requested schema.',
    ].join('\n');

    const response = await ai.models.generateContent({
      model: 'gemini-3.5-flash-lite',
      contents: [
        {
          inlineData: {
            data: base64,
            mimeType,
          },
        },
        prompt,
      ],
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            distance_km: { type: Type.NUMBER, nullable: true },
            duration_minutes: { type: Type.NUMBER, nullable: true },
            duration_seconds: { type: Type.NUMBER, nullable: true },
            avg_pace: { type: Type.STRING, nullable: true },
            elevation_gain_m: { type: Type.NUMBER, nullable: true },
            run_date: { type: Type.STRING, nullable: true },
            title: { type: Type.STRING, nullable: true },
            math_consistent: { type: Type.BOOLEAN },
            notes: { type: Type.STRING },
          },
          required: [
            'distance_km',
            'duration_minutes',
            'duration_seconds',
            'avg_pace',
            'elevation_gain_m',
            'run_date',
            'title',
            'math_consistent',
            'notes',
          ],
        },
        temperature: 0.1,
      },
    });

    const rawText = response.text?.trim();
    if (!rawText) {
      return NextResponse.json(
        { error: 'AI returned an empty response. Please enter your run details manually.' },
        { status: 502 }
      );
    }

    const parsed = JSON.parse(rawText) as {
      distance_km?: number | null;
      duration_minutes?: number | null;
      duration_seconds?: number | null;
      avg_pace?: string | null;
      elevation_gain_m?: number | null;
      run_date?: string | null;
      title?: string | null;
      math_consistent?: boolean;
      notes?: string;
    };

    const distanceKm =
      typeof parsed.distance_km === 'number' &&
      Number.isFinite(parsed.distance_km) &&
      parsed.distance_km > 0
        ? Number(parsed.distance_km.toFixed(2))
        : null;

    const mins =
      typeof parsed.duration_minutes === 'number' &&
      Number.isFinite(parsed.duration_minutes) &&
      parsed.duration_minutes >= 0
        ? Math.floor(parsed.duration_minutes)
        : null;
    const secs =
      typeof parsed.duration_seconds === 'number' &&
      Number.isFinite(parsed.duration_seconds) &&
      parsed.duration_seconds >= 0
        ? Math.round(parsed.duration_seconds)
        : 0;

    const totalSeconds = mins !== null ? mins * 60 + secs : null;
    const movingTimeHms = totalSeconds && totalSeconds > 0 ? formatHMS(totalSeconds) : null;

    const runDate =
      typeof parsed.run_date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(parsed.run_date.trim())
        ? parsed.run_date.trim()
        : todayMY;

    const elevationGainM =
      typeof parsed.elevation_gain_m === 'number' &&
      Number.isFinite(parsed.elevation_gain_m) &&
      parsed.elevation_gain_m >= 0
        ? Number(parsed.elevation_gain_m.toFixed(1))
        : null;

    const hasValidNumbers = distanceKm !== null && totalSeconds !== null && totalSeconds > 0;
    const sanityError =
      hasValidNumbers && distanceKm && totalSeconds
        ? validateRunSanity(distanceKm, totalSeconds)
        : null;
    const autoVerifiable =
      hasValidNumbers && !sanityError && parsed.math_consistent !== false;

    return NextResponse.json({
      distance_km: distanceKm,
      duration_minutes: mins,
      duration_seconds: secs,
      moving_time_hms: movingTimeHms,
      avg_pace: parsed.avg_pace?.trim() || null,
      elevation_gain_m: elevationGainM,
      run_date: runDate,
      title: parsed.title?.trim() || null,
      math_consistent: Boolean(parsed.math_consistent),
      notes: (parsed.notes ?? '').trim(),
      auto_verifiable: autoVerifiable,
      sanity_warning: sanityError,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? `Could not read screenshot: ${err.message}`
            : 'Could not read screenshot. Please enter details manually.',
      },
      { status: 502 }
    );
  }
}
