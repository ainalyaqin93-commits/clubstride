import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Mail, Lock, User, CheckCircle2, AlertCircle } from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import { isSupabaseConfigured } from '@/lib/supabase/config';
import { LoginSubmitButton } from '@/components/LoginSubmitButton';

export const dynamic = 'force-dynamic';

interface LoginPageProps {
  searchParams: Promise<{
    mode?: string;
    error?: string;
    message?: string;
  }>;
}

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const params = await searchParams;
  const mode: 'signin' | 'signup' = params.mode === 'signup' ? 'signup' : 'signin';
  const error = params.error ?? null;
  const message = params.message ?? null;

  if (isSupabaseConfigured()) {
    const supabase = await createClient();
    if (supabase) {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (user) {
        redirect('/');
      }
    }
  }

  const formAction = mode === 'signup' ? '/api/auth/signup' : '/api/auth/login';

  return (
    <div className="mx-auto flex max-w-md flex-col justify-center px-4 py-14 sm:px-6">
      <div className="mb-8 text-center">
        <span className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-ink font-display text-lg font-extrabold text-white">
          CS
        </span>
        <h1 className="font-display text-3xl font-bold tracking-tight text-ink">
          {mode === 'signin' ? 'Sign in to ClubStride' : 'Create your runner account'}
        </h1>
        <p className="mt-2 text-sm text-ink-secondary">
          Run Together. Rank Further. Powered by Supabase Auth — no Strava OAuth required.
        </p>
      </div>

      <div className="card-surface relative z-10 p-6 sm:p-8">
        <div
          role="tablist"
          aria-label="Authentication mode"
          className="relative z-10 mb-6 grid grid-cols-2 rounded-lg bg-surface-muted p-1"
        >
          <a
            href="/login?mode=signin"
            role="tab"
            aria-selected={mode === 'signin'}
            className={`flex min-h-[44px] items-center justify-center rounded-md py-2 text-sm font-semibold transition-colors touch-manipulation select-none ${
              mode === 'signin' ? 'bg-surface text-ink shadow-xs' : 'text-ink-muted hover:text-ink'
            }`}
          >
            Sign in
          </a>
          <a
            href="/login?mode=signup"
            role="tab"
            aria-selected={mode === 'signup'}
            className={`flex min-h-[44px] items-center justify-center rounded-md py-2 text-sm font-semibold transition-colors touch-manipulation select-none ${
              mode === 'signup' ? 'bg-surface text-ink shadow-xs' : 'text-ink-muted hover:text-ink'
            }`}
          >
            Sign up
          </a>
        </div>

        {error && (
          <div
            role="alert"
            className="mb-4 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-800"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
            <span className="break-words">{error}</span>
          </div>
        )}

        {message && (
          <div
            role="status"
            className="mb-4 flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-sm text-emerald-800"
          >
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
            <span className="break-words">{message}</span>
          </div>
        )}

        <button
          type="button"
          disabled
          aria-disabled="true"
          title="Google OAuth is coming soon once configured in Supabase"
          className="btn-secondary flex w-full items-center justify-center gap-2.5 py-2.5 text-sm font-semibold opacity-60 cursor-not-allowed"
        >
          <svg className="h-4 w-4 opacity-70" viewBox="0 0 24 24" aria-hidden="true">
            <path
              fill="#4285F4"
              d="M23.49 12.27c0-.81-.07-1.6-.21-2.36H12v4.47h6.44a5.5 5.5 0 0 1-2.39 3.61v3h3.87c2.26-2.08 3.57-5.15 3.57-8.72Z"
            />
            <path
              fill="#34A853"
              d="M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.87-3c-1.07.72-2.44 1.15-4.06 1.15-3.12 0-5.77-2.11-6.71-4.95H1.29v3.11A12 12 0 0 0 12 24Z"
            />
            <path
              fill="#FBBC05"
              d="M5.29 14.29A7.2 7.2 0 0 1 4.91 12c0-.79.14-1.56.38-2.29V6.6H1.29A12 12 0 0 0 0 12c0 1.94.46 3.77 1.29 5.4l4-3.11Z"
            />
            <path
              fill="#EA4335"
              d="M12 4.76c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.29 6.6l4 3.11C6.23 6.87 8.88 4.76 12 4.76Z"
            />
          </svg>
          <span>Continue with Google</span>
          <span className="rounded-full bg-surface-muted px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-ink-muted">
            Coming soon
          </span>
        </button>

        <div className="my-5 flex items-center gap-3 text-xs text-ink-muted">
          <div className="h-px flex-1 bg-border" />
          <span>or continue with email</span>
          <div className="h-px flex-1 bg-border" />
        </div>

        <form action={formAction} method="POST" noValidate className="space-y-4">
          {mode === 'signup' && (
            <div>
              <label htmlFor="fullName" className="mb-1.5 block text-sm font-medium text-ink">
                Full Name
              </label>
              <div className="relative">
                <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
                <input
                  id="fullName"
                  name="fullName"
                  type="text"
                  autoComplete="name"
                  placeholder="Alex Rivera"
                  className="input-field pl-9"
                />
              </div>
            </div>
          )}

          <div>
            <label htmlFor="email" className="mb-1.5 block text-sm font-medium text-ink">
              Email Address
            </label>
            <div className="relative">
              <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
              <input
                id="email"
                name="email"
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
                className="input-field pl-9"
              />
            </div>
          </div>

          <div>
            <label htmlFor="password" className="mb-1.5 block text-sm font-medium text-ink">
              Password
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
              <input
                id="password"
                name="password"
                type="password"
                autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                placeholder="At least 6 characters"
                className="input-field pl-9"
              />
            </div>
          </div>

          <LoginSubmitButton mode={mode} />
        </form>

        <div className="mt-5 border-t border-border pt-4 text-center text-sm text-ink-secondary">
          {mode === 'signin' ? (
            <>
              New to ClubStride?{' '}
              <a
                href="/login?mode=signup"
                className="font-semibold text-accent underline underline-offset-2 hover:text-accent-hover"
              >
                Create an account
              </a>
            </>
          ) : (
            <>
              Already have an account?{' '}
              <a
                href="/login?mode=signin"
                className="font-semibold text-accent underline underline-offset-2 hover:text-accent-hover"
              >
                Sign in
              </a>
            </>
          )}
        </div>
      </div>

      <p className="mt-6 text-center text-xs text-ink-muted">
        Every account automatically links to a profile in the{' '}
        <code className="font-mono">athletes</code> table.{' '}
        <Link href="/leaderboards" className="underline underline-offset-2 hover:text-ink">
          Browse leaderboards first
        </Link>
        .
      </p>
    </div>
  );
}
