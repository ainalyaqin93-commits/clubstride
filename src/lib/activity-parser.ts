import type { ParsedActivity } from '@/types/database';

function haversineMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function toISODate(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export async function parseGpxFile(file: File): Promise<ParsedActivity> {
  const text = await file.text();
  const parser = new DOMParser();
  const doc = parser.parseFromString(text, 'application/xml');

  const parseError = doc.querySelector('parsererror');
  if (parseError) {
    throw new Error(`Invalid GPX XML in "${file.name}".`);
  }

  const nameNode = doc.querySelector('trk > name') ?? doc.querySelector('metadata > name');
  const title = nameNode?.textContent?.trim() || file.name.replace(/\.gpx$/i, '');

  const points = Array.from(doc.querySelectorAll('trkpt'));
  if (points.length < 2) {
    throw new Error(`"${file.name}" does not contain enough GPS track points.`);
  }

  let totalMeters = 0;
  let elevationGain = 0;
  let movingSeconds = 0;

  let prevLat: number | null = null;
  let prevLon: number | null = null;
  let prevEle: number | null = null;
  let prevTime: number | null = null;
  let firstDate: Date | null = null;

  for (const pt of points) {
    const lat = Number(pt.getAttribute('lat'));
    const lon = Number(pt.getAttribute('lon'));
    if (Number.isNaN(lat) || Number.isNaN(lon)) continue;

    if (prevLat !== null && prevLon !== null) {
      const seg = haversineMeters(prevLat, prevLon, lat, lon);
      if (seg < 500) {
        totalMeters += seg;
      }
    }

    const eleText = pt.querySelector('ele')?.textContent;
    if (eleText !== undefined && eleText !== null) {
      const ele = Number(eleText);
      if (!Number.isNaN(ele)) {
        if (prevEle !== null && ele > prevEle) {
          const gain = ele - prevEle;
          if (gain >= 0.3 && gain < 50) {
            elevationGain += gain;
          }
        }
        prevEle = ele;
      }
    }

    const timeText = pt.querySelector('time')?.textContent;
    if (timeText) {
      const ts = new Date(timeText).getTime();
      if (!Number.isNaN(ts)) {
        if (!firstDate) firstDate = new Date(ts);
        if (prevTime !== null) {
          const delta = (ts - prevTime) / 1000;
          // Exclude pauses longer than 30 seconds between trackpoints
          if (delta > 0 && delta <= 30) {
            movingSeconds += delta;
          }
        }
        prevTime = ts;
      }
    }

    prevLat = lat;
    prevLon = lon;
  }

  const distanceKm = Number((totalMeters / 1000).toFixed(2));
  if (distanceKm <= 0) {
    throw new Error(`Could not extract distance from "${file.name}".`);
  }

  const activityDate = toISODate(firstDate ?? new Date());
  const externalId = `${file.name}-${file.size}-${activityDate}`;

  return {
    fileName: file.name,
    source: 'gpx',
    title,
    distance_km: distanceKm,
    moving_seconds: Math.max(60, Math.round(movingSeconds)),
    elevation_gain_m: Number(elevationGain.toFixed(1)),
    activity_date: activityDate,
    external_id: externalId,
  };
}

interface FitSession {
  total_distance?: number;
  total_timer_time?: number;
  total_elapsed_time?: number;
  total_ascent?: number;
  start_time?: Date | string;
}

interface FitParsedData {
  sessions?: FitSession[];
  records?: Array<{
    distance?: number;
    enhanced_altitude?: number;
    altitude?: number;
    timestamp?: Date | string;
  }>;
}

export async function parseFitFile(file: File): Promise<ParsedActivity> {
  const buffer = await file.arrayBuffer();
  const fitModule = await import('fit-file-parser');
  const FitParser = fitModule.default ?? (fitModule as unknown as new (opts: Record<string, unknown>) => {
    parse: (buf: ArrayBuffer, cb: (err?: string, data?: FitParsedData) => void) => void;
  });

  const parser = new FitParser({
    force: true,
    speedUnit: 'km/h',
    lengthUnit: 'km',
    temperatureUnit: 'celsius',
    elapsedRecordField: true,
    mode: 'list',
  });

  const data = await new Promise<FitParsedData>((resolve, reject) => {
    parser.parse(buffer, (error, parsed) => {
      if (error || !parsed) {
        reject(new Error(`Failed to parse "${file.name}": ${error ?? 'empty FIT payload'}`));
      } else {
        resolve(parsed as unknown as FitParsedData);
      }
    });
  });

  const session = data.sessions?.[0];
  let distanceKm = Number(session?.total_distance ?? 0);
  let movingSeconds = Number(session?.total_timer_time ?? session?.total_elapsed_time ?? 0);
  let elevationGain = Number(session?.total_ascent ?? 0);
  let startTime = session?.start_time ? new Date(session.start_time) : null;

  if (distanceKm <= 0 && data.records?.length) {
    const lastWithDist = [...data.records].reverse().find((r) => typeof r.distance === 'number');
    if (lastWithDist?.distance) {
      distanceKm = Number(lastWithDist.distance);
    }
  }

  if ((!startTime || Number.isNaN(startTime.getTime())) && data.records?.[0]?.timestamp) {
    startTime = new Date(data.records[0].timestamp);
  }

  if (distanceKm <= 0) {
    throw new Error(`Could not extract distance from FIT file "${file.name}".`);
  }

  const activityDate =
    startTime && !Number.isNaN(startTime.getTime()) ? toISODate(startTime) : toISODate(new Date());

  return {
    fileName: file.name,
    source: 'fit',
    title: file.name.replace(/\.fit$/i, ''),
    distance_km: Number(distanceKm.toFixed(2)),
    moving_seconds: Math.max(60, Math.round(movingSeconds || distanceKm * 360)),
    elevation_gain_m: Number(Math.max(0, elevationGain).toFixed(1)),
    activity_date: activityDate,
    external_id: `${file.name}-${file.size}-${activityDate}`,
  };
}

export async function parseActivityFile(file: File): Promise<ParsedActivity> {
  const lower = file.name.toLowerCase();
  if (lower.endsWith('.gpx')) return parseGpxFile(file);
  if (lower.endsWith('.fit')) return parseFitFile(file);
  throw new Error(`Unsupported file type "${file.name}". Please upload .fit or .gpx files.`);
}
