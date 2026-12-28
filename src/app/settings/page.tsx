import Link from 'next/link';
import {
  User,
  RefreshCw,
  KeyRound,
  CheckCircle2,
  AlertCircle,
  ShieldCheck,
  Database,
  Users,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import { isSupabaseConfigured } from '@/lib/supabase/config';
import { SyncStatusBadge } from '@/components/SyncStatusBadge';
import { SubmitButton } from '@/components/SubmitButton';
import type { Athlete } from '@/types/database';

export const dynamic = 'force-dynamic';

interface SettingsPageProps {
  searchParams: Promise<{
    intervalsSuccess?: string;
    intervalsError?: string;
    profileSuccess?: string;
    profileError?: string;
  }>;
}

export default async function SettingsPage({ searchParams }: SettingsPageProps) {
  const params = await searchParams;
  const intervalsSuccess = params.intervalsSuccess ?? null;
  const intervalsError = params.intervalsError ?? null;
  const profileSuccess = params.profileSuccess ?? null;
  const profileError = params.profileError ?? null;

  const configured = isSupabaseConfigured();
  let userEmail: string | null = null;
  let athlete: Athlete | null = null;
  let joinedClubsCount = 0;

  if (configured) {
    const supabase = await createClient();
    if (supabase) {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (user) {
        userEmail = user.email ?? null;
        const [{ data: row }, { count }] = await Promise.all([
          supabase.from('athletes').select('*').eq('id', user.id).maybeSingle(),
          supabase
            .from('club_members')
            .select('*', { count: 'exact', head: true })
            .eq('athlete_id', user.id),
        ]);

        if (row) {
          athlete = row as Athlete;
        }
        joinedClubsCount = count ?? 0;
      }
    }
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 space-y-8">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight text-ink">Settings</h1>
          <p className="mt-1 text-sm text-ink-secondary">
            Manage your ClubStride athlete profile and Intervals.icu watch auto-sync.
          </p>
        </div>
        {athlete && <SyncStatusBadge lastSyncedAt={athlete.last_synced_at} />}
      </div>

      {!configured && (
        <section className="card-surface p-6 space-y-4">
          <div className="flex items-center gap-2.5">
            <Database className="h-5 w-5 text-accent" />
            <h2 className="font-display text-lg font-bold text-ink">Supabase Setup Checklist</h2>
          </div>
          <ol className="list-decimal list-inside space-y-2 text-sm text-ink-secondary">
            <li>Create a free-tier project at supabase.com.</li>
            <li>
              Copy your project URL, anon key, and service role key into{' '}
              <code className="rounded bg-surface-muted px-1.5 py-0.5 font-mono text-xs">.env.local</code>:
              <pre className="mt-2 overflow-x-auto rounded-lg bg-ink px-4 py-3 text-xs text-neutral-100">
{`NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key`}
              </pre>
            </li>
            <li>
              Open the Supabase SQL Editor and execute{' '}
              <code className="rounded bg-surface-muted px-1.5 py-0.5 font-mono text-xs">
                supabase/schema.sql
              </code>{' '}
              to create tables, the <code className="font-mono text-xs">enforce_max_3_clubs</code> trigger, RLS policies, and leaderboard views.
            </li>
            <li>Restart the Next.js dev server so environment variables are loaded.</li>
          </ol>
        </section>
      )}

      {configured && !userEmail && (
        <div className="card-surface flex flex-wrap items-center justify-between gap-4 p-6">
          <div>
            <h2 className="font-display text-lg font-bold text-ink">Sign in to manage settings</h2>
            <p className="mt-1 text-sm text-ink-secondary">
              You are not currently signed in. Sign in to save your athlete profile and Intervals.icu credentials.
            </p>
          </div>
          <a href="/login" className="btn-primary px-5 py-2.5 text-sm">
            Sign in
          </a>
        </div>
      )}

      {/* Connect Intervals.icu Card (Optional / Collapsed by default) */}
      <details
        open={Boolean(intervalsError || intervalsSuccess)}
        className="group card-surface overflow-hidden"
      >
        <summary className="nav-summary flex cursor-pointer flex-wrap items-center justify-between gap-4 p-6 sm:px-8 touch-manipulation select-none hover:bg-surface-muted/40">
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent">
              <KeyRound className="h-5 w-5" />
            </span>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-lg font-bold text-ink">Connect Intervals.icu</h2>
                <span className="rounded-full bg-surface-muted px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-ink-muted">
                  Optional
                </span>
              </div>
              <p className="mt-0.5 text-xs text-ink-secondary">
                Auto-sync Garmin, COROS, Polar, and Suunto runs directly from Intervals.icu — zero Strava API limits.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-border bg-surface-muted px-3 py-1 text-xs font-medium text-ink-secondary">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
              Garmin · COROS · Polar · Suunto
            </span>
            <span className="text-xs font-semibold text-accent group-open:hidden">Expand</span>
            <span className="hidden text-xs font-semibold text-ink-muted group-open:inline">Hide</span>
          </div>
        </summary>

        <div className="border-t border-border p-6 sm:p-8 space-y-5">
        {intervalsError && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-800"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
            <span className="break-words">{intervalsError}</span>
          </div>
        )}

        {intervalsSuccess && (
          <div
            role="status"
            className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-800"
          >
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
            <span className="break-words">{intervalsSuccess}</span>
          </div>
        )}

        <form action="/api/settings/intervals" method="POST" className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="intervalsId" className="mb-1.5 block text-sm font-medium text-ink">
                Intervals.icu Athlete ID
              </label>
              <input
                id="intervalsId"
                name="intervalsAthleteId"
                type="text"
                defaultValue={athlete?.intervals_athlete_id ?? ''}
                placeholder="i123456"
                className="input-field font-mono text-sm"
              />
            </div>

            <div>
              <label htmlFor="intervalsKey" className="mb-1.5 block text-sm font-medium text-ink">
                Intervals.icu API Key
              </label>
              <input
                id="intervalsKey"
                name="intervalsApiKey"
                type="password"
                defaultValue={athlete?.intervals_api_key ?? ''}
                placeholder="Paste your API key"
                className="input-field font-mono text-sm"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <p className="text-xs text-ink-muted">
              Find these in Intervals.icu under{' '}
              <span className="font-medium text-ink-secondary">Settings → Developer Settings</span>.
            </p>
            <div className="flex flex-wrap items-center gap-2.5">
              <SubmitButton
                pendingText="Saving..."
                className="btn-secondary inline-flex min-h-[42px] items-center gap-2 px-4 py-2 text-sm cursor-pointer touch-manipulation disabled:opacity-60"
              >
                Save Credentials
              </SubmitButton>
              <SubmitButton
                pendingText="Syncing..."
                formAction="/api/intervals/sync"
                formMethod="POST"
                className="btn-primary inline-flex min-h-[42px] items-center gap-2 px-4 py-2 text-sm cursor-pointer touch-manipulation disabled:opacity-60"
              >
                <RefreshCw className="h-4 w-4" />
                Sync Now
              </SubmitButton>
            </div>
          </div>
        </form>
        </div>
      </details>

      {/* Athlete Profile Card */}
      <section className="card-surface p-6 sm:p-8 space-y-5">
        <div className="flex items-center justify-between border-b border-border pb-4">
          <div className="flex items-center gap-2.5">
            <User className="h-5 w-5 text-ink-muted" />
            <h2 className="font-display text-lg font-bold text-ink">Athlete Profile</h2>
          </div>
          <Link
            href="/clubs"
            className="inline-flex items-center gap-1.5 rounded-full bg-surface-muted px-3 py-1 text-xs font-medium text-ink-secondary hover:text-ink"
          >
            <Users className="h-3.5 w-3.5" />
            {joinedClubsCount} / 3 Clubs
          </Link>
        </div>

        {profileError && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-800"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
            <span className="break-words">{profileError}</span>
          </div>
        )}

        {profileSuccess && (
          <div
            role="status"
            className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-800"
          >
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
            <span className="break-words">{profileSuccess}</span>
          </div>
        )}

        <form action="/api/settings/profile" method="POST" className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="profileName" className="mb-1.5 block text-sm font-medium text-ink">
                Display Name
              </label>
              <input
                id="profileName"
                name="fullName"
                type="text"
                defaultValue={athlete?.full_name ?? ''}
                placeholder="Alex Rivera"
                className="input-field"
              />
            </div>

            <div>
              <label htmlFor="profileCity" className="mb-1.5 block text-sm font-medium text-ink">
                City
              </label>
              <input
                id="profileCity"
                name="city"
                type="text"
                defaultValue={athlete?.city ?? ''}
                placeholder="Melaka"
                className="input-field"
              />
            </div>
          </div>

          <div>
            <label htmlFor="profileBio" className="mb-1.5 block text-sm font-medium text-ink">
              Bio
            </label>
            <textarea
              id="profileBio"
              name="bio"
              rows={2}
              defaultValue={athlete?.bio ?? ''}
              placeholder="Marathon build, morning track sessions, and coffee stops."
              className="input-field resize-none"
            />
          </div>

          <div className="flex justify-end">
            <SubmitButton
              pendingText="Saving..."
              className="btn-primary inline-flex min-h-[42px] items-center gap-2 px-5 py-2 text-sm cursor-pointer touch-manipulation disabled:opacity-60"
            >
              Save Profile
            </SubmitButton>
          </div>
        </form>
      </section>
    </div>
  );
}
