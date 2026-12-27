'use client';

import { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import {
  PlusCircle,
  UploadCloud,
  FileCheck2,
  Trash2,
  CheckCircle2,
  AlertCircle,
  Clock,
  Mountain,
  Calendar,
  Image as ImageIcon,
  Ruler,
  History,
  Link2,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import {
  parseDurationToSeconds,
  formatSecondsToHMS,
  formatPace,
  formatDistance,
  formatDateShort,
} from '@/lib/format';
import { parseActivityFile } from '@/lib/activity-parser';
import { recordActivityAndUpdateStats } from '@/lib/activity-service';
import { VerificationBadge } from '@/components/VerificationBadge';
import type { ActivityCache, ParsedActivity } from '@/types/database';

interface LogActivityClientProps {
  configured: boolean;
  initialTab: 'manual' | 'batch';
  serverUser: {
    id: string;
    email: string | null;
  } | null;
  initialSuccess?: string | null;
  initialError?: string | null;
  recentActivities?: ActivityCache[];
}

export function LogActivityClient({
  configured,
  initialTab,
  serverUser,
  initialSuccess = null,
  initialError = null,
  recentActivities = [],
}: LogActivityClientProps) {
  const [user, setUser] = useState(serverUser);
  const [activeTab, setActiveTab] = useState<'manual' | 'batch'>(initialTab);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    setUser(serverUser);
  }, [serverUser]);

  // Manual form preview state (form submits directly to POST /api/activities/manual)
  const [distanceKm, setDistanceKm] = useState('');
  const [movingTime, setMovingTime] = useState('00:45:00');
  const [activityDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [proofFileName, setProofFileName] = useState<string | null>(null);
  const [proofFileSize, setProofFileSize] = useState<string | null>(null);
  const [proofPreviewUrl, setProofPreviewUrl] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (proofPreviewUrl) {
        URL.revokeObjectURL(proofPreviewUrl);
      }
    };
  }, [proofPreviewUrl]);

  function handleProofImageChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0] ?? null;
    if (proofPreviewUrl) {
      URL.revokeObjectURL(proofPreviewUrl);
    }
    if (!file) {
      setProofFileName(null);
      setProofFileSize(null);
      setProofPreviewUrl(null);
      return;
    }
    setProofFileName(file.name);
    setProofFileSize(
      file.size < 1024 * 1024
        ? `${Math.max(1, Math.round(file.size / 1024))} KB`
        : `${(file.size / (1024 * 1024)).toFixed(1)} MB`
    );
    setProofPreviewUrl(URL.createObjectURL(file));
  }

  // Batch upload state
  const [dragActive, setDragActive] = useState(false);
  const [parsedFiles, setParsedFiles] = useState<ParsedActivity[]>([]);
  const [batchParsing, setBatchParsing] = useState(false);
  const [batchSubmitting, setBatchSubmitting] = useState(false);
  const [batchSuccess, setBatchSuccess] = useState<string | null>(null);
  const [batchError, setBatchError] = useState<string | null>(null);

  const parsedDuration = parseDurationToSeconds(movingTime);
  const parsedDistNum = Number(distanceKm);
  const previewPace =
    parsedDistNum > 0 && parsedDuration ? formatPace(parsedDistNum, parsedDuration) : '—';

  const handleFilesSelected = useCallback(async (fileList: FileList | File[]) => {
    setBatchError(null);
    setBatchSuccess(null);
    const files = Array.from(fileList);
    if (files.length === 0) return;

    setBatchParsing(true);
    const results: ParsedActivity[] = [];
    const errors: string[] = [];

    for (const file of files) {
      try {
        const parsed = await parseActivityFile(file);
        results.push(parsed);
      } catch (err) {
        errors.push(err instanceof Error ? err.message : `Could not parse ${file.name}`);
      }
    }

    if (results.length > 0) {
      setParsedFiles((prev) => [...prev, ...results]);
    }
    if (errors.length > 0) {
      setBatchError(errors.join(' '));
    }
    setBatchParsing(false);
  }, []);

  async function handleCommitBatch() {
    setBatchError(null);
    setBatchSuccess(null);

    if (parsedFiles.length === 0) return;

    if (!configured) {
      setBatchError('Connect Supabase in .env.local to import parsed activities.');
      return;
    }

    const supabase = createClient();
    if (!supabase || !user) {
      setBatchError('Please sign in before importing activity files.');
      return;
    }

    setBatchSubmitting(true);
    let savedCount = 0;
    const failed: string[] = [];

    for (const item of parsedFiles) {
      try {
        await recordActivityAndUpdateStats(supabase, {
          athleteId: user.id,
          source: item.source,
          title: item.title,
          distanceKm: item.distance_km,
          movingSeconds: item.moving_seconds,
          elevationGainM: item.elevation_gain_m,
          activityDate: item.activity_date,
          externalId: item.external_id,
          verificationStatus: 'verified',
        });
        savedCount += 1;
      } catch (err) {
        failed.push(`${item.fileName}: ${err instanceof Error ? err.message : 'failed'}`);
      }
    }

    setBatchSubmitting(false);

    if (savedCount > 0) {
      setBatchSuccess(
        `Imported ${savedCount} verified activit${savedCount === 1 ? 'y' : 'ies'} into activity_cache and updated monthly_stats.`
      );
      setParsedFiles([]);
    }
    if (failed.length > 0) {
      setBatchError(`Some files could not be saved: ${failed.join(' | ')}`);
    }
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 space-y-8">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight text-ink">
            Log Activity
          </h1>
          <p className="mt-1.5 text-sm text-ink-secondary">
            Quick manual entries with proof images are submitted as{' '}
            <span className="font-semibold text-amber-800">Pending</span> for admin verification. Batch{' '}
            <code className="rounded bg-surface-muted px-1 py-0.5 font-mono text-xs">.fit</code> /{' '}
            <code className="rounded bg-surface-muted px-1 py-0.5 font-mono text-xs">.gpx</code> uploads are automatically{' '}
            <span className="font-semibold text-emerald-700">Verified</span>.
          </p>
        </div>

        <Link href="/admin/verify" className="btn-secondary inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold">
          Verify queue
        </Link>
      </div>

      {configured && !user && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950">
          <span>Sign in to save activities to your athlete profile and climb the leaderboards.</span>
          <a href="/login" className="btn-primary px-3.5 py-1.5 text-xs">
            Sign in
          </a>
        </div>
      )}

      {/* Mode Switcher — standard <a> links so tab switching works even with restricted JS */}
      <div
        role="tablist"
        aria-label="Activity logging mode"
        className="relative z-10 inline-flex flex-wrap rounded-xl border border-border bg-surface p-1"
      >
        <a
          href="/log"
          role="tab"
          aria-selected={activeTab === 'manual'}
          onClick={() => setActiveTab('manual')}
          className={`inline-flex min-h-[44px] items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition-colors touch-manipulation select-none ${
            activeTab === 'manual' ? 'bg-ink text-white' : 'text-ink-secondary hover:text-ink'
          }`}
        >
          <PlusCircle className="h-4 w-4" />
          Quick Manual Entry
        </a>
        <a
          href="/log?tab=upload"
          role="tab"
          aria-selected={activeTab === 'batch'}
          onClick={() => setActiveTab('batch')}
          className={`inline-flex min-h-[44px] items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition-colors touch-manipulation select-none ${
            activeTab === 'batch' ? 'bg-ink text-white' : 'text-ink-secondary hover:text-ink'
          }`}
        >
          <UploadCloud className="h-4 w-4" />
          Batch .fit / .gpx Upload
        </a>
      </div>

      {activeTab === 'manual' ? (
        <form
          action="/api/activities/manual"
          method="POST"
          encType="multipart/form-data"
          className="card-surface p-6 sm:p-8 space-y-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-4">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-lg font-bold text-ink">Quick Manual Entry</h2>
                <VerificationBadge status="pending" />
              </div>
              <p className="text-xs text-ink-muted">
                Pace limits: 2:30/km to 20:00/km · Max 100 km per run · Duplicate entries rejected.
              </p>
            </div>
            <div className="rounded-lg bg-surface-muted px-3 py-1.5 text-right">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
                Estimated Pace
              </div>
              <div className="font-display text-sm font-bold text-ink tabular-nums">
                {previewPace}
              </div>
            </div>
          </div>

          {initialError && (
            <div role="alert" className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-800">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
              <span className="break-words">{initialError}</span>
            </div>
          )}

          {initialSuccess && (
            <div role="status" className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-800">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
              <span className="break-words">{initialSuccess}</span>
            </div>
          )}

          <div className="grid gap-5 sm:grid-cols-2">
            <div>
              <label htmlFor="distance" className="mb-1.5 flex items-center gap-1.5 text-sm font-medium text-ink">
                <Ruler className="h-4 w-4 text-ink-muted" />
                Distance (km) <span className="text-accent">*</span>
              </label>
              <input
                id="distance"
                name="distanceKm"
                type="number"
                step="0.01"
                min="0.1"
                max="100"
                required
                value={distanceKm}
                onChange={(e) => setDistanceKm(e.target.value)}
                placeholder="10.00"
                className="input-field tabular-nums"
              />
            </div>

            <div>
              <label htmlFor="movingTime" className="mb-1.5 flex items-center gap-1.5 text-sm font-medium text-ink">
                <Clock className="h-4 w-4 text-ink-muted" />
                Moving Time (HH:MM:SS) <span className="text-accent">*</span>
              </label>
              <input
                id="movingTime"
                name="movingTime"
                type="text"
                required
                pattern="\d{1,3}:[0-5]\d:[0-5]\d"
                value={movingTime}
                onChange={(e) => setMovingTime(e.target.value)}
                placeholder="00:48:30"
                className="input-field tabular-nums"
              />
            </div>

            <div>
              <label htmlFor="elevation" className="mb-1.5 flex items-center gap-1.5 text-sm font-medium text-ink">
                <Mountain className="h-4 w-4 text-ink-muted" />
                Elevation Gain (m) <span className="text-xs text-ink-muted font-normal">(optional)</span>
              </label>
              <input
                id="elevation"
                name="elevationM"
                type="number"
                step="0.5"
                min="0"
                placeholder="85"
                className="input-field tabular-nums"
              />
            </div>

            <div>
              <label htmlFor="activityDate" className="mb-1.5 flex items-center gap-1.5 text-sm font-medium text-ink">
                <Calendar className="h-4 w-4 text-ink-muted" />
                Activity Date <span className="text-accent">*</span>
              </label>
              <input
                id="activityDate"
                name="activityDate"
                type="date"
                required
                defaultValue={activityDate}
                className="input-field tabular-nums"
              />
            </div>
          </div>

          <div>
            <label htmlFor="runTitle" className="mb-1.5 block text-sm font-medium text-ink">
              Run Title <span className="text-xs text-ink-muted font-normal">(optional)</span>
            </label>
            <input
              id="runTitle"
              name="title"
              type="text"
              placeholder="Morning tempo along the park loop"
              className="input-field"
            />
          </div>

          <div className="space-y-4 rounded-xl border border-border bg-canvas/60 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
                Activity Proof (Provide a Screenshot or Public Link)
              </p>
            </div>

            <div>
              <label htmlFor="proofUrl" className="mb-1.5 flex items-center gap-1.5 text-sm font-medium text-ink">
                <Link2 className="h-4 w-4 text-ink-muted" />
                Proof Activity Link (Garmin Connect / Strava / COROS / Zepp){' '}
                <span className="text-xs text-ink-muted font-normal">(optional)</span>
              </label>
              <input
                id="proofUrl"
                name="proofUrl"
                type="url"
                pattern="https?://.*"
                placeholder="https://connect.garmin.com/modern/activity/..."
                className="input-field"
              />
              <p className="mt-1.5 text-xs text-ink-secondary">
                Make sure your activity privacy is set to Everyone / Followers (not Only Me) so club admins can verify it.
              </p>
            </div>

            <div className="flex items-center gap-3 text-[11px] font-medium uppercase tracking-wider text-ink-muted">
              <span className="h-px flex-1 bg-border" />
              <span>or attach screenshot</span>
              <span className="h-px flex-1 bg-border" />
            </div>

            <div>
              <label
                htmlFor="proof-image"
                className="mb-1.5 flex items-center gap-1.5 text-sm font-medium text-ink"
              >
                <ImageIcon className="h-4 w-4 text-ink-muted" />
                Screenshot / Proof Image{' '}
                <span className="text-xs text-ink-muted font-normal">(optional)</span>
              </label>

              <label
                htmlFor="proof-image"
                className="relative z-10 flex min-h-[104px] w-full cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-border-strong bg-surface px-4 py-5 text-center transition-colors hover:border-ink/40 touch-manipulation"
              >
                <input
                  id="proof-image"
                  name="proofFile"
                  type="file"
                  accept="image/*"
                  onChange={handleProofImageChange}
                  className="absolute inset-0 z-20 h-full w-full cursor-pointer opacity-0"
                />
                <ImageIcon className="mb-2 h-6 w-6 text-accent" />
                <span className="text-sm font-semibold text-ink">
                  {proofFileName ? 'Tap to change screenshot' : 'Tap to choose screenshot image'}
                </span>
                <span className="mt-0.5 text-xs text-ink-muted">
                  PNG, JPG, or WebP · Max 10 MB
                </span>
              </label>

              {proofFileName && proofPreviewUrl && (
                <div className="mt-3 flex items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50/70 p-2.5">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={proofPreviewUrl}
                    alt={`Preview of ${proofFileName}`}
                    className="h-14 w-14 shrink-0 rounded-lg border border-border object-cover bg-surface"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-semibold text-ink">{proofFileName}</p>
                    <p className="text-[11px] text-emerald-800">
                      Ready to upload{proofFileSize ? ` · ${proofFileSize}` : ''}
                    </p>
                  </div>
                </div>
              )}

              <p className="mt-1.5 text-xs text-ink-secondary">
                Tip: Make sure your screenshot shows the full date (not &apos;Today&apos; / &apos;Yesterday&apos;), name, distance, time, and pace — or upload a .fit/.gpx file for instant verification.
              </p>

              <p className="mt-1 text-[11px] text-ink-muted">
                Note: If an in-app preview pane blocks the device file picker, use the Proof Activity Link field above instead.
              </p>
            </div>
          </div>

          <div>
            <label htmlFor="notes" className="mb-1.5 block text-sm font-medium text-ink">
              Notes <span className="text-xs text-ink-muted font-normal">(optional)</span>
            </label>
            <textarea
              id="notes"
              name="notes"
              rows={2}
              placeholder="Weather, route conditions, or effort notes..."
              className="input-field resize-none"
            />
          </div>

          <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs text-ink-muted">
              Saved as <code className="font-mono">pending</code> in{' '}
              <code className="font-mono">activity_cache</code> until approved on{' '}
              <Link href="/admin/verify" className="underline underline-offset-2 hover:text-ink">
                /admin/verify
              </Link>
              .
            </p>
            <button
              type="submit"
              className="btn-primary inline-flex min-h-[44px] items-center justify-center gap-2 px-6 py-2.5 text-sm cursor-pointer touch-manipulation"
            >
              <PlusCircle className="h-4 w-4" />
              Submit for Verification
            </button>
          </div>
        </form>
      ) : (
        <div className="card-surface p-6 sm:p-8 space-y-6">
          <div className="border-b border-border pb-4 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display text-lg font-bold text-ink">Batch .fit / .gpx Upload</h2>
              <VerificationBadge status="verified" />
            </div>
            <p className="text-xs text-ink-muted">
              Drag and drop one or more watch exports. Files with real GPS/device data are automatically marked Verified.
            </p>
          </div>

          {batchError && (
            <div role="alert" className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-800">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
              <span>{batchError}</span>
            </div>
          )}

          {batchSuccess && (
            <div role="status" className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-800">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
              <span>{batchSuccess}</span>
            </div>
          )}

          <label
            htmlFor="batch-files"
            onDragOver={(e) => {
              e.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragActive(false);
              if (e.dataTransfer.files?.length) {
                handleFilesSelected(e.dataTransfer.files);
              }
            }}
            className={`relative z-10 flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-12 text-center transition-colors touch-manipulation ${
              dragActive
                ? 'border-accent bg-accent-soft'
                : 'border-border-strong bg-canvas hover:border-ink/40'
            }`}
          >
            <input
              id="batch-files"
              type="file"
              accept=".fit,.gpx"
              multiple
              className="absolute inset-0 z-20 h-full w-full cursor-pointer opacity-0"
              onChange={(e) => {
                if (e.target.files?.length) {
                  handleFilesSelected(e.target.files);
                  e.target.value = '';
                }
              }}
            />
            <UploadCloud className="mb-3 h-9 w-9 text-accent" />
            <p className="font-display text-base font-semibold text-ink">
              {batchParsing ? 'Parsing activity files...' : 'Drop .fit or .gpx files here'}
            </p>
            <p className="mt-1 text-xs text-ink-muted">
              Supports Garmin, COROS, Polar, Suunto, and Apple Watch exports · Tap to browse
            </p>
          </label>

          {parsedFiles.length > 0 && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="flex items-center gap-2 text-sm font-semibold text-ink">
                  <FileCheck2 className="h-4 w-4 text-emerald-600" />
                  Ready to import ({parsedFiles.length})
                </h3>
                <button
                  type="button"
                  onClick={() => setParsedFiles([])}
                  className="text-xs font-medium text-ink-muted hover:text-red-700 cursor-pointer"
                >
                  Clear list
                </button>
              </div>

              <div className="overflow-x-auto rounded-xl border border-border">
                <table className="w-full text-left text-sm">
                  <thead className="bg-surface-muted text-xs font-semibold uppercase tracking-wider text-ink-muted">
                    <tr>
                      <th className="px-4 py-2.5">File</th>
                      <th className="px-4 py-2.5">Date</th>
                      <th className="px-4 py-2.5 text-right">Distance</th>
                      <th className="px-4 py-2.5 text-right">Moving Time</th>
                      <th className="px-4 py-2.5 text-right">Elevation</th>
                      <th className="px-4 py-2.5 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border bg-surface">
                    {parsedFiles.map((item, idx) => (
                      <tr key={`${item.external_id}-${idx}`}>
                        <td className="px-4 py-3 font-medium text-ink">
                          <div className="max-w-[200px] truncate">{item.title}</div>
                          <div className="text-[11px] text-ink-muted uppercase">{item.source}</div>
                        </td>
                        <td className="px-4 py-3 text-ink-secondary tabular-nums">
                          {item.activity_date}
                        </td>
                        <td className="px-4 py-3 text-right font-semibold text-ink tabular-nums">
                          {formatDistance(item.distance_km, 2)} km
                        </td>
                        <td className="px-4 py-3 text-right text-ink-secondary tabular-nums">
                          {formatSecondsToHMS(item.moving_seconds)}
                        </td>
                        <td className="px-4 py-3 text-right text-ink-secondary tabular-nums">
                          {item.elevation_gain_m} m
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() =>
                              setParsedFiles((prev) => prev.filter((_, i) => i !== idx))
                            }
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-ink-muted hover:bg-red-50 hover:text-red-700 cursor-pointer"
                            title="Remove file"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={handleCommitBatch}
                  disabled={batchSubmitting}
                  className="btn-primary inline-flex items-center gap-2 px-6 py-2.5 text-sm cursor-pointer"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  {batchSubmitting
                    ? 'Importing activities...'
                    : `Import ${parsedFiles.length} Verified Activit${parsedFiles.length === 1 ? 'y' : 'ies'}`}
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Recent Submissions with Verification Badges */}
      {user && recentActivities.length > 0 && (
        <section className="space-y-3">
          <h2 className="flex items-center gap-2 font-display text-lg font-bold text-ink">
            <History className="h-4 w-4 text-ink-muted" />
            Your Recent Activities
          </h2>
          <div className="card-surface overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-border bg-surface-muted/60 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                  <tr>
                    <th className="px-4 py-2.5">Activity</th>
                    <th className="px-4 py-2.5">Date</th>
                    <th className="px-4 py-2.5 text-right">Distance</th>
                    <th className="px-4 py-2.5 text-right">Time</th>
                    <th className="px-4 py-2.5 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {recentActivities.map((act) => (
                    <tr key={act.id} className="hover:bg-canvas/60">
                      <td className="px-4 py-3">
                        <div className="font-medium text-ink">{act.title || 'Logged Run'}</div>
                        <div className="text-[11px] uppercase text-ink-muted">{act.source}</div>
                      </td>
                      <td className="px-4 py-3 text-xs text-ink-secondary tabular-nums">
                        {formatDateShort(act.activity_date)}
                      </td>
                      <td className="px-4 py-3 text-right font-semibold text-ink tabular-nums">
                        {formatDistance(act.distance_km, 2)} km
                      </td>
                      <td className="px-4 py-3 text-right text-ink-secondary tabular-nums">
                        {formatSecondsToHMS(act.moving_seconds)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <VerificationBadge status={act.verification_status ?? 'verified'} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
