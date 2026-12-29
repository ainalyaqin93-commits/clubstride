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
  Loader2,
  Sparkles,
  RefreshCw,
  X,
  ZoomIn,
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
import { SubmitButton } from '@/components/SubmitButton';
import type { ActivityCache, ParsedActivity } from '@/types/database';

const MAX_SCREENSHOT_BATCH = 5;

interface ScreenshotBatchItem {
  id: string;
  file: File;
  fileName: string;
  status: 'queued' | 'reading' | 'ready' | 'error';
  error?: string;
  title: string;
  run_date: string;
  distance_km: string;
  moving_time_hms: string;
  avg_pace: string;
  elevation_gain_m: string;
  notes: string;
}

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

  // Manual form controlled state (auto-filled by AI screenshot reader, submitted to POST /api/activities/manual)
  const [distanceKm, setDistanceKm] = useState('');
  const [movingTime, setMovingTime] = useState('00:45:00');
  const [elevationM, setElevationM] = useState('');
  const [activityDate, setActivityDate] = useState(() =>
    new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Kuala_Lumpur',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date())
  );
  const [runTitle, setRunTitle] = useState('');
  const [proofFileName, setProofFileName] = useState<string | null>(null);
  const [proofFileSize, setProofFileSize] = useState<string | null>(null);
  const [proofPreviewUrl, setProofPreviewUrl] = useState<string | null>(null);
  const [extracting, setExtracting] = useState(false);
  const [extractProgress, setExtractProgress] = useState<string | null>(null);
  const [extractStatus, setExtractStatus] = useState<{
    type: 'success' | 'warning';
    text: string;
  } | null>(null);

  // Batch screenshot review state (2 to 5 screenshots, kept in memory only — never uploaded to Storage)
  const [screenshotBatch, setScreenshotBatch] = useState<ScreenshotBatchItem[]>([]);
  const [savingBatchRuns, setSavingBatchRuns] = useState(false);
  const [batchSaveStatus, setBatchSaveStatus] = useState<{
    type: 'success' | 'warning' | 'error';
    text: string;
  } | null>(null);
  const [showRefModal, setShowRefModal] = useState(false);

  useEffect(() => {
    if (!showRefModal) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') setShowRefModal(false);
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showRefModal]);

  useEffect(() => {
    return () => {
      if (proofPreviewUrl) {
        URL.revokeObjectURL(proofPreviewUrl);
      }
    };
  }, [proofPreviewUrl]);

  async function callExtractScreenshot(file: File) {
    const fd = new FormData();
    fd.set('file', file);
    const res = await fetch('/api/activities/extract-screenshot', {
      method: 'POST',
      body: fd,
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(
        data.error || 'Could not read screenshot automatically. Please retry or edit manually.'
      );
    }
    return data as {
      distance_km: number | null;
      moving_time_hms: string | null;
      avg_pace: string | null;
      elevation_gain_m: number | null;
      run_date: string | null;
      title: string | null;
      notes: string;
      sanity_warning: string | null;
    };
  }

  async function processBatchItemsSequentially(items: ScreenshotBatchItem[]) {
    setExtracting(true);
    for (let i = 0; i < items.length; i += 1) {
      const target = items[i];
      setExtractProgress(`Reading ${i + 1} of ${items.length}...`);
      setScreenshotBatch((prev) =>
        prev.map((it) =>
          it.id === target.id ? { ...it, status: 'reading', error: undefined } : it
        )
      );

      try {
        const data = await callExtractScreenshot(target.file);
        const hasCore = Boolean(
          typeof data.distance_km === 'number' &&
            data.distance_km > 0 &&
            data.moving_time_hms
        );

        setScreenshotBatch((prev) =>
          prev.map((it) =>
            it.id === target.id
              ? {
                  ...it,
                  status: hasCore ? 'ready' : 'error',
                  error: hasCore
                    ? data.sanity_warning ?? undefined
                    : data.notes || 'Missing distance or duration — please fill in manually or retry.',
                  title: data.title || target.fileName.replace(/\.[^.]+$/, ''),
                  run_date:
                    data.run_date && /^\d{4}-\d{2}-\d{2}$/.test(data.run_date)
                      ? data.run_date
                      : it.run_date,
                  distance_km:
                    typeof data.distance_km === 'number' && data.distance_km > 0
                      ? String(data.distance_km)
                      : '',
                  moving_time_hms: data.moving_time_hms || '',
                  avg_pace: data.avg_pace || '',
                  elevation_gain_m:
                    typeof data.elevation_gain_m === 'number' && data.elevation_gain_m >= 0
                      ? String(data.elevation_gain_m)
                      : '0',
                  notes: data.notes || '',
                }
              : it
          )
        );
      } catch (err) {
        setScreenshotBatch((prev) =>
          prev.map((it) =>
            it.id === target.id
              ? {
                  ...it,
                  status: 'error',
                  error:
                    err instanceof Error
                      ? err.message
                      : 'Failed to read screenshot — retry or remove.',
                }
              : it
          )
        );
      }
    }
    setExtractProgress(null);
    setExtracting(false);
  }

  async function handleRetryScreenshot(itemId: string) {
    const target = screenshotBatch.find((it) => it.id === itemId);
    if (!target || extracting) return;
    await processBatchItemsSequentially([target]);
  }

  function updateBatchItem(
    itemId: string,
    patch: Partial<
      Pick<
        ScreenshotBatchItem,
        'title' | 'run_date' | 'distance_km' | 'moving_time_hms' | 'avg_pace' | 'elevation_gain_m' | 'error'
      >
    >
  ) {
    setScreenshotBatch((prev) =>
      prev.map((it) => {
        if (it.id !== itemId) return it;
        const next = { ...it, ...patch };
        if (next.status === 'error' && (patch.distance_km !== undefined || patch.moving_time_hms !== undefined)) {
          const d = Number(next.distance_km);
          const s = parseDurationToSeconds(next.moving_time_hms);
          if (d > 0 && s) {
            next.status = 'ready';
            next.error = undefined;
          }
        }
        return next;
      })
    );
  }

  function removeBatchItem(itemId: string) {
    setScreenshotBatch((prev) => prev.filter((it) => it.id !== itemId));
  }

  async function handleSaveAllBatchRuns() {
    setBatchSaveStatus(null);
    const validCandidates = screenshotBatch.filter((it) => it.status !== 'reading' && it.status !== 'queued');
    if (validCandidates.length === 0) return;

    if (!configured || !user) {
      setBatchSaveStatus({
        type: 'error',
        text: 'Please sign in before saving runs.',
      });
      return;
    }

    setSavingBatchRuns(true);
    try {
      const res = await fetch('/api/activities/batch-save', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          runs: validCandidates.map((it) => ({
            id: it.id,
            title: it.title,
            run_date: it.run_date,
            distance_km: it.distance_km,
            moving_time_hms: it.moving_time_hms,
            elevation_gain_m: it.elevation_gain_m,
            avg_pace: it.avg_pace,
            notes: it.notes,
          })),
        }),
      });

      const data = await res.json();
      if (!res.ok && !Array.isArray(data.results)) {
        setBatchSaveStatus({
          type: 'error',
          text: data.error || 'Could not save runs. Please try again.',
        });
        return;
      }

      const results = (data.results ?? []) as Array<{
        id?: string;
        ok: boolean;
        error?: string;
      }>;
      const savedIds = new Set(results.filter((r) => r.ok && r.id).map((r) => r.id as string));
      const errorsById = new Map(
        results.filter((r) => !r.ok && r.id).map((r) => [r.id as string, r.error || 'Failed to save.'])
      );

      // Discard saved items (and their in-memory File references) immediately; keep only failed items for editing/retry
      setScreenshotBatch((prev) =>
        prev
          .filter((it) => !savedIds.has(it.id))
          .map((it) =>
            errorsById.has(it.id)
              ? { ...it, status: 'error', error: errorsById.get(it.id) }
              : it
          )
      );

      const savedCount = Number(data.savedCount ?? savedIds.size);
      const failedCount = Number(data.failedCount ?? errorsById.size);

      if (savedCount > 0 && failedCount === 0) {
        setBatchSaveStatus({
          type: 'success',
          text: `Saved ${savedCount} of ${savedCount} run${savedCount === 1 ? '' : 's'}! All screenshots were discarded from memory (0 KB stored).`,
        });
      } else if (savedCount > 0 && failedCount > 0) {
        setBatchSaveStatus({
          type: 'warning',
          text: `Saved ${savedCount} run${savedCount === 1 ? '' : 's'}, but ${failedCount} failed — check the remaining card${failedCount === 1 ? '' : 's'} below to edit or retry.`,
        });
      } else {
        setBatchSaveStatus({
          type: 'error',
          text: `No runs were saved (${failedCount} failed). Check the highlighted card${failedCount === 1 ? '' : 's'} below.`,
        });
      }
    } catch {
      setBatchSaveStatus({
        type: 'error',
        text: 'Network error while saving batch runs. Please try again.',
      });
    } finally {
      setSavingBatchRuns(false);
    }
  }

  async function handleProofImageChange(e: React.ChangeEvent<HTMLInputElement>) {
    const selectedFiles = Array.from(e.target.files ?? []);
    if (proofPreviewUrl) {
      URL.revokeObjectURL(proofPreviewUrl);
    }
    setExtractStatus(null);
    setBatchSaveStatus(null);

    if (selectedFiles.length === 0) {
      setProofFileName(null);
      setProofFileSize(null);
      setProofPreviewUrl(null);
      return;
    }

    // Single-screenshot flow: keep existing effortless auto-fill into the main form
    if (selectedFiles.length === 1 && screenshotBatch.length === 0) {
      const file = selectedFiles[0];
      setProofFileName(file.name);
      setProofFileSize(
        file.size < 1024 * 1024
          ? `${Math.max(1, Math.round(file.size / 1024))} KB`
          : `${(file.size / (1024 * 1024)).toFixed(1)} MB`
      );
      setProofPreviewUrl(URL.createObjectURL(file));

      setExtracting(true);
      setExtractProgress('Reading 1 of 1...');
      try {
        const data = await callExtractScreenshot(file);
        const filled: string[] = [];
        if (typeof data.distance_km === 'number' && data.distance_km > 0) {
          setDistanceKm(String(data.distance_km));
          filled.push(`${data.distance_km} km`);
        }
        if (typeof data.moving_time_hms === 'string' && data.moving_time_hms) {
          setMovingTime(data.moving_time_hms);
          filled.push(data.moving_time_hms);
        }
        if (typeof data.elevation_gain_m === 'number' && data.elevation_gain_m >= 0) {
          setElevationM(String(data.elevation_gain_m));
        }
        if (typeof data.run_date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(data.run_date)) {
          setActivityDate(data.run_date);
        }
        if (typeof data.title === 'string' && data.title) {
          setRunTitle(data.title);
        }

        if (filled.length === 0) {
          setExtractStatus({
            type: 'warning',
            text:
              data.notes ||
              'Could not read distance/time clearly. Please fill them in manually (will stay pending review).',
          });
        } else if (data.sanity_warning) {
          setExtractStatus({
            type: 'warning',
            text: `Auto-filled ${filled.join(' · ')}, but flagged: ${data.sanity_warning}`,
          });
        } else {
          setExtractStatus({
            type: 'success',
            text: `Auto-filled ${filled.join(' · ')}${data.avg_pace ? ` (${data.avg_pace})` : ''}! Review and tap Save / Submit for instant verification.`,
          });
        }
      } catch (err) {
        setExtractStatus({
          type: 'warning',
          text:
            err instanceof Error
              ? err.message
              : 'Could not reach the screenshot reader. You can still enter your run details manually.',
        });
      } finally {
        setExtractProgress(null);
        setExtracting(false);
      }
      return;
    }

    // Batch screenshot flow (2–5 images per batch, never stored in Supabase Storage)
    setProofFileName(null);
    setProofFileSize(null);
    setProofPreviewUrl(null);

    const remainingSlots = Math.max(0, MAX_SCREENSHOT_BATCH - screenshotBatch.length);
    if (remainingSlots === 0) {
      setExtractStatus({
        type: 'warning',
        text: `Batch limit reached (${MAX_SCREENSHOT_BATCH} screenshots max). Save or remove existing cards to add more.`,
      });
      e.target.value = '';
      return;
    }

    const capped = selectedFiles.slice(0, remainingSlots);
    if (selectedFiles.length > remainingSlots) {
      setExtractStatus({
        type: 'warning',
        text: `Capped at ${MAX_SCREENSHOT_BATCH} screenshots per batch to avoid timeouts. Reading the first ${capped.length} images.`,
      });
    }

    const todayKL = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Kuala_Lumpur',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());

    const newItems: ScreenshotBatchItem[] = capped.map((file, idx) => ({
      id: `ss-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
      file,
      fileName: file.name,
      status: 'queued',
      title: file.name.replace(/\.[^.]+$/, ''),
      run_date: todayKL,
      distance_km: '',
      moving_time_hms: '',
      avg_pace: '',
      elevation_gain_m: '0',
      notes: '',
    }));

    setScreenshotBatch((prev) => [...prev, ...newItems]);
    e.target.value = '';
    await processBatchItemsSequentially(newItems);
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
                <h2 className="font-display text-lg font-bold text-ink">Run Entry &amp; Auto-Fill</h2>
                {!extracting && extractStatus && (
                  <VerificationBadge
                    status={extractStatus.type === 'success' ? 'verified' : 'pending'}
                  />
                )}
              </div>
              <p className="text-xs text-ink-muted">
                Pace limits: 2:30/km to 27:00/km · Max 100 km per run · Duplicate entries rejected.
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

          {/* Step 1: Screenshot Proof Uploader with Instant AI Auto-Fill */}
          <div className="space-y-4 rounded-xl border border-border bg-canvas/60 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-ink-muted">
                <Sparkles className="h-3.5 w-3.5 text-accent" />
                1. Upload Screenshot{screenshotBatch.length > 0 ? 's' : ''} to Auto-Fill (or Enter Below)
              </p>
              {screenshotBatch.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setScreenshotBatch([]);
                    setBatchSaveStatus(null);
                  }}
                  disabled={extracting || savingBatchRuns}
                  className="text-xs font-medium text-ink-muted hover:text-red-700 cursor-pointer disabled:opacity-50"
                >
                  Clear batch
                </button>
              )}
            </div>

            {/* Strava Reference Screenshot Card */}
            <div className="rounded-xl border border-border bg-surface-muted/60 p-4 text-center space-y-3">
              <div className="space-y-0.5">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                  Reference Example / Contoh Rujukan
                </p>
                <h3 className="text-sm font-semibold text-ink">
                  Strava Reference Screenshot (Accepted)
                </h3>
              </div>

              <div className="flex justify-center">
                <button
                  type="button"
                  onClick={() => setShowRefModal(true)}
                  aria-label="Tap to view Strava reference screenshot full size"
                  className="group relative inline-block w-full max-w-[260px] overflow-hidden rounded-xl border border-border bg-surface shadow-sm transition-transform hover:scale-[1.01] focus:outline-none focus:ring-2 focus:ring-accent cursor-pointer touch-manipulation"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src="/images/strava-example.jpg"
                    alt="Accepted Strava screenshot example showing athlete name, distance, moving time, and elevation gain"
                    className="block h-auto w-full object-contain"
                  />
                  <span className="absolute right-2 bottom-2 inline-flex items-center gap-1 rounded-full bg-ink/75 px-2.5 py-1 text-[11px] font-medium text-white backdrop-blur-sm transition-opacity group-hover:bg-ink/90">
                    <ZoomIn className="h-3 w-3" />
                    Tap to enlarge
                  </span>
                </button>
              </div>

              <p className="text-xs text-ink-secondary">
                Must clearly show: athlete name, distance, moving time, and elevation gain.
              </p>
            </div>

            <div>
              <label
                htmlFor="proof-image"
                className="relative z-10 flex min-h-[108px] w-full cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-border-strong bg-surface px-4 py-5 text-center transition-colors hover:border-ink/40 touch-manipulation"
              >
                <input
                  id="proof-image"
                  name="proofFile"
                  type="file"
                  accept="image/*"
                  multiple
                  onChange={handleProofImageChange}
                  className="absolute inset-0 z-20 h-full w-full cursor-pointer opacity-0"
                />
                {extracting ? (
                  <>
                    <Loader2 className="mb-2 h-6 w-6 animate-spin text-accent" />
                    <span className="text-sm font-semibold text-ink">
                      {extractProgress || 'Reading screenshot...'}
                    </span>
                    <span className="mt-0.5 text-xs text-ink-muted">
                      Extracting distance, time, date &amp; title with Gemini AI
                    </span>
                  </>
                ) : (
                  <>
                    <ImageIcon className="mb-2 h-6 w-6 text-accent" />
                    <span className="text-sm font-semibold text-ink">
                      {screenshotBatch.length > 0
                        ? `Tap to add more screenshots (${screenshotBatch.length}/${MAX_SCREENSHOT_BATCH})`
                        : proofFileName
                          ? 'Tap to change screenshot'
                          : 'Tap to upload run screenshot(s)'}
                    </span>
                    <span className="mt-0.5 text-xs text-ink-muted">
                      PNG, JPG, or WebP · Up to {MAX_SCREENSHOT_BATCH} screenshots per batch · Auto-fills &amp; verifies
                    </span>
                  </>
                )}
              </label>

              {screenshotBatch.length === 0 && proofFileName && proofPreviewUrl && (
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
                      {extracting
                        ? extractProgress || 'Reading screenshot...'
                        : `Ready to save${proofFileSize ? ` · ${proofFileSize}` : ''}`}
                    </p>
                  </div>
                </div>
              )}

              {extractStatus && (
                <div
                  role={extractStatus.type === 'warning' ? 'alert' : 'status'}
                  className={`mt-3 flex items-start gap-2 rounded-lg border px-3 py-2 text-xs ${
                    extractStatus.type === 'success'
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                      : 'border-amber-200 bg-amber-50 text-amber-900'
                  }`}
                >
                  {extractStatus.type === 'success' ? (
                    <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                  ) : (
                    <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
                  )}
                  <span>{extractStatus.text}</span>
                </div>
              )}

              {batchSaveStatus && (
                <div
                  role={batchSaveStatus.type === 'success' ? 'status' : 'alert'}
                  className={`mt-3 flex items-start gap-2 rounded-lg border px-3 py-2.5 text-xs ${
                    batchSaveStatus.type === 'success'
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                      : batchSaveStatus.type === 'warning'
                        ? 'border-amber-200 bg-amber-50 text-amber-900'
                        : 'border-red-200 bg-red-50 text-red-800'
                  }`}
                >
                  {batchSaveStatus.type === 'success' ? (
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                  ) : (
                    <AlertCircle
                      className={`mt-0.5 h-4 w-4 shrink-0 ${
                        batchSaveStatus.type === 'warning' ? 'text-amber-600' : 'text-red-600'
                      }`}
                    />
                  )}
                  <span className="break-words">{batchSaveStatus.text}</span>
                </div>
              )}

              <p className="mt-2 text-xs text-ink-secondary">
                Screenshots are read automatically by AI and deleted immediately after verification to keep ClubStride fast and lightweight.
              </p>
            </div>

            {screenshotBatch.length === 0 && (
              <>
                <div className="flex items-center gap-3 text-[11px] font-medium uppercase tracking-wider text-ink-muted">
                  <span className="h-px flex-1 bg-border" />
                  <span>or paste public link</span>
                  <span className="h-px flex-1 bg-border" />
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
              </>
            )}
          </div>

          {screenshotBatch.length > 0 ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="flex items-center gap-2 text-sm font-semibold text-ink">
                  <FileCheck2 className="h-4 w-4 text-accent" />
                  Review Extracted Runs ({screenshotBatch.filter((it) => it.status === 'ready').length} of{' '}
                  {screenshotBatch.length} ready)
                </h3>
                <span className="text-xs text-ink-muted">
                  Edit any field before saving · Images are never stored
                </span>
              </div>

              <div className="space-y-3">
                {screenshotBatch.map((item, idx) => (
                  <div
                    key={item.id}
                    className={`rounded-xl border p-4 space-y-3 transition-colors ${
                      item.status === 'ready'
                        ? 'border-emerald-200 bg-surface'
                        : item.status === 'error'
                          ? 'border-red-200 bg-red-50/40'
                          : 'border-border bg-surface'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2">
                        <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-surface-muted text-xs font-bold text-ink tabular-nums">
                          {idx + 1}
                        </span>
                        <span className="truncate text-xs font-semibold text-ink">{item.fileName}</span>
                        {item.status === 'queued' && (
                          <span className="inline-flex items-center rounded-full bg-surface-muted px-2 py-0.5 text-[11px] font-medium text-ink-muted">
                            Queued
                          </span>
                        )}
                        {item.status === 'reading' && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-accent-soft px-2 py-0.5 text-[11px] font-medium text-accent">
                            <Loader2 className="h-3 w-3 animate-spin" />
                            Reading...
                          </span>
                        )}
                        {item.status === 'ready' && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                            <CheckCircle2 className="h-3 w-3" />
                            Ready
                          </span>
                        )}
                        {item.status === 'error' && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-red-100 px-2 py-0.5 text-[11px] font-semibold text-red-800">
                            <AlertCircle className="h-3 w-3" />
                            Failed
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5">
                        {item.status === 'error' && (
                          <button
                            type="button"
                            onClick={() => handleRetryScreenshot(item.id)}
                            disabled={extracting || savingBatchRuns}
                            className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-border bg-surface px-2.5 py-1 text-xs font-medium text-ink hover:bg-surface-muted cursor-pointer disabled:opacity-50"
                          >
                            <RefreshCw className="h-3.5 w-3.5" />
                            Retry
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => removeBatchItem(item.id)}
                          disabled={item.status === 'reading' || savingBatchRuns}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-ink-muted hover:bg-red-50 hover:text-red-700 cursor-pointer disabled:opacity-40"
                          title="Remove run"
                          aria-label={`Remove ${item.fileName}`}
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>

                    {item.error && (
                      <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs text-amber-900">
                        {item.error}
                      </p>
                    )}

                    {(item.status === 'ready' || item.status === 'error') && (
                      <div className="grid gap-3 sm:grid-cols-3">
                        <div className="sm:col-span-2">
                          <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                            Title
                          </label>
                          <input
                            type="text"
                            value={item.title}
                            onChange={(e) => updateBatchItem(item.id, { title: e.target.value })}
                            placeholder="Morning run"
                            className="input-field py-2 text-xs"
                          />
                        </div>

                        <div>
                          <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                            Run Date
                          </label>
                          <input
                            type="date"
                            value={item.run_date}
                            onChange={(e) => updateBatchItem(item.id, { run_date: e.target.value })}
                            className="input-field py-2 text-xs tabular-nums"
                          />
                        </div>

                        <div>
                          <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                            Distance (km)
                          </label>
                          <input
                            type="number"
                            step="0.01"
                            min="0.1"
                            max="100"
                            value={item.distance_km}
                            onChange={(e) => updateBatchItem(item.id, { distance_km: e.target.value })}
                            placeholder="10.00"
                            className="input-field py-2 text-xs tabular-nums"
                          />
                        </div>

                        <div>
                          <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                            Duration (HH:MM:SS)
                          </label>
                          <input
                            type="text"
                            value={item.moving_time_hms}
                            onChange={(e) =>
                              updateBatchItem(item.id, { moving_time_hms: e.target.value })
                            }
                            placeholder="00:48:30"
                            className="input-field py-2 text-xs tabular-nums"
                          />
                        </div>

                        <div>
                          <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                            Avg Pace
                          </label>
                          <input
                            type="text"
                            value={item.avg_pace}
                            onChange={(e) => updateBatchItem(item.id, { avg_pace: e.target.value })}
                            placeholder="5:15 /km"
                            className="input-field py-2 text-xs tabular-nums"
                          />
                        </div>

                        <div>
                          <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                            Elevation (m)
                          </label>
                          <input
                            type="number"
                            step="0.5"
                            min="0"
                            value={item.elevation_gain_m}
                            onChange={(e) =>
                              updateBatchItem(item.id, { elevation_gain_m: e.target.value })
                            }
                            placeholder="0"
                            className="input-field py-2 text-xs tabular-nums"
                          />
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>

              <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-xs text-ink-muted">
                  Valid runs are saved directly as <span className="font-semibold text-emerald-700">Verified</span> in your running log.
                </p>
                <button
                  type="button"
                  onClick={handleSaveAllBatchRuns}
                  disabled={
                    extracting ||
                    savingBatchRuns ||
                    screenshotBatch.filter((it) => it.status === 'ready').length === 0
                  }
                  className="btn-primary inline-flex min-h-[44px] items-center justify-center gap-2 px-6 py-2.5 text-sm cursor-pointer touch-manipulation disabled:opacity-60"
                >
                  {savingBatchRuns ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Saving runs...
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="h-4 w-4" />
                      Save All Runs ({screenshotBatch.filter((it) => it.status === 'ready').length})
                    </>
                  )}
                </button>
              </div>
            </div>
          ) : (
            <>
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
                    value={elevationM}
                    onChange={(e) => setElevationM(e.target.value)}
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
                    value={activityDate}
                    onChange={(e) => setActivityDate(e.target.value)}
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
                  value={runTitle}
                  onChange={(e) => setRunTitle(e.target.value)}
                  placeholder="Morning tempo along the park loop"
                  className="input-field"
                />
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
                  Valid screenshots are automatically marked <span className="font-semibold text-emerald-700">Verified</span>; unreadable entries go to{' '}
                  <Link href="/admin/verify" className="underline underline-offset-2 hover:text-ink">
                    /admin/verify
                  </Link>
                  .
                </p>
                <SubmitButton
                  pendingText="Saving..."
                  disabled={extracting}
                  className="btn-primary inline-flex min-h-[44px] items-center justify-center gap-2 px-6 py-2.5 text-sm cursor-pointer touch-manipulation disabled:opacity-60"
                >
                  <PlusCircle className="h-4 w-4" />
                  Save / Submit
                </SubmitButton>
              </div>
            </>
          )}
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

      {showRefModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Strava Reference Screenshot"
          onClick={() => setShowRefModal(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative flex max-h-[90vh] w-full max-w-md flex-col overflow-hidden rounded-2xl bg-surface shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-border px-4 py-3">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
                  Reference Example / Contoh Rujukan
                </p>
                <h3 className="text-sm font-semibold text-ink">
                  Strava Reference Screenshot (Accepted)
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowRefModal(false)}
                aria-label="Close reference screenshot preview"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-ink-muted hover:bg-surface-muted hover:text-ink cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="overflow-auto bg-canvas p-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/images/strava-example.jpg"
                alt="Full-size Strava reference screenshot example"
                className="mx-auto block h-auto w-full rounded-xl border border-border object-contain"
              />
            </div>
            <div className="border-t border-border px-4 py-2.5 text-center text-xs text-ink-secondary">
              Must clearly show: athlete name, distance, moving time, and elevation gain.
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
