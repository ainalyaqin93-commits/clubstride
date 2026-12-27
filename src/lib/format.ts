export type SyncStatusTone = 'green' | 'yellow' | 'red' | 'neutral';

export interface SyncStatusInfo {
  tone: SyncStatusTone;
  label: string;
  detail: string;
}

export function getSyncStatus(lastSyncedAt: string | null | undefined): SyncStatusInfo {
  if (!lastSyncedAt) {
    return {
      tone: 'neutral',
      label: 'Never synced',
      detail: 'No activity synced yet',
    };
  }

  const syncedDate = new Date(lastSyncedAt);
  if (Number.isNaN(syncedDate.getTime())) {
    return {
      tone: 'neutral',
      label: 'Unknown',
      detail: 'Sync timestamp unavailable',
    };
  }

  const diffMs = Date.now() - syncedDate.getTime();
  const diffHours = Math.max(0, diffMs / (1000 * 60 * 60));
  const diffDays = diffHours / 24;

  if (diffHours <= 24) {
    const label = diffHours < 1 ? 'Synced just now' : `Synced ${Math.floor(diffHours)}h ago`;
    return {
      tone: 'green',
      label: 'Active (≤24h)',
      detail: label,
    };
  }

  if (diffDays < 7) {
    const days = Math.max(2, Math.floor(diffDays));
    return {
      tone: 'yellow',
      label: `${days}d ago`,
      detail: `Last synced ${days} days ago (2–6 day window)`,
    };
  }

  const days = Math.floor(diffDays);
  return {
    tone: 'red',
    label: `${days}d ago`,
    detail: `Last synced over 7 days ago (${days}d)`,
  };
}

export function parseDurationToSeconds(input: string): number | null {
  const trimmed = input.trim();
  const match = /^(\d{1,3}):([0-5]\d):([0-5]\d)$/.exec(trimmed);
  if (!match) return null;

  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  const seconds = Number(match[3]);
  const total = hours * 3600 + minutes * 60 + seconds;
  return total > 0 ? total : null;
}

export function formatSecondsToHMS(totalSeconds: number): string {
  const safe = Math.max(0, Math.round(totalSeconds));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  return [h, m, s].map((v) => String(v).padStart(2, '0')).join(':');
}

export function formatDistance(km: number | null | undefined, digits = 1): string {
  const value = Number(km ?? 0);
  return value.toLocaleString('en-US', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

export function formatHours(hours: number | null | undefined): string {
  const value = Number(hours ?? 0);
  return `${value.toLocaleString('en-US', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  })} h`;
}

export function formatPace(distanceKm: number, movingSeconds: number): string {
  if (distanceKm <= 0 || movingSeconds <= 0) return '—';
  const secPerKm = movingSeconds / distanceKm;
  const mins = Math.floor(secPerKm / 60);
  const secs = Math.round(secPerKm % 60);
  if (secs === 60) {
    return `${mins + 1}:00 /km`;
  }
  return `${mins}:${String(secs).padStart(2, '0')} /km`;
}

export function formatDateShort(dateStr: string | null | undefined): string {
  if (!dateStr) return '—';
  const date = new Date(dateStr.includes('T') ? dateStr : `${dateStr}T00:00:00`);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function formatDateTimeShort(dateStr: string | null | undefined): string {
  if (!dateStr) return '—';
  const date = new Date(dateStr);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 64);
}
