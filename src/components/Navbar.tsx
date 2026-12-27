'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Home,
  Trophy,
  Users,
  PlusCircle,
  User,
  Settings,
  ShieldCheck,
  LogOut,
  LogIn,
  Menu,
  X,
} from 'lucide-react';
import { DEFAULT_AVATARS } from '@/lib/avatars';

const NAV_ITEMS = [
  { href: '/', label: 'Home', icon: Home },
  { href: '/leaderboards', label: 'Leaderboards', icon: Trophy },
  { href: '/clubs', label: 'Clubs', icon: Users },
  { href: '/log', label: 'Log Activity', icon: PlusCircle },
  { href: '/admin/verify', label: 'Verify Runs', icon: ShieldCheck },
  { href: '/profile', label: 'Profile', icon: User },
  { href: '/settings', label: 'Settings', icon: Settings },
];

interface NavbarProps {
  isConfigured: boolean;
  initialUserEmail?: string | null;
  initialAthlete?: {
    fullName: string;
    avatarUrl: string | null;
    subtitle: string | null;
  } | null;
}

export function Navbar({
  initialUserEmail = null,
  initialAthlete = null,
}: NavbarProps) {
  const pathname = usePathname();
  const isSignedIn = Boolean(initialUserEmail);
  const avatarSrc = initialAthlete?.avatarUrl || DEFAULT_AVATARS[0].src;

  const visibleNavItems = NAV_ITEMS.filter((item) =>
    item.href === '/profile' ? isSignedIn : true
  );

  return (
    <header className="sticky top-0 z-40 border-b border-border bg-surface/95 backdrop-blur supports-[backdrop-filter]:bg-surface/80">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
        <a href="/" className="flex items-center gap-2.5 shrink-0">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-ink text-white font-display font-extrabold text-sm tracking-tight">
            CS
          </span>
          <div className="flex flex-col leading-none">
            <span className="font-display text-lg font-extrabold tracking-tight text-ink">
              Club<span className="text-accent">Stride</span>
            </span>
            <span className="hidden text-[10px] font-medium tracking-wide text-ink-muted sm:block">
              Run Together. Rank Further.
            </span>
          </div>
        </a>

        {/* Desktop nav */}
        <nav className="hidden md:flex items-center gap-1" aria-label="Main navigation">
          {visibleNavItems.map((item) => {
            const isActive =
              item.href === '/' ? pathname === '/' : pathname.startsWith(item.href);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-surface-muted text-ink'
                    : 'text-ink-secondary hover:bg-surface-muted/70 hover:text-ink'
                }`}
              >
                <Icon className={`h-4 w-4 ${isActive ? 'text-accent' : 'text-ink-muted'}`} />
                {item.label}
              </Link>
            );
          })}
        </nav>

        {/* Desktop right actions */}
        <div className="hidden md:flex items-center gap-2.5">
          <Link
            href="/log"
            className="btn-primary inline-flex items-center gap-1.5 px-3.5 py-2 text-sm"
          >
            <PlusCircle className="h-4 w-4" />
            Log Run
          </Link>

          {isSignedIn ? (
            <form action="/api/auth/logout" method="POST">
              <button
                type="submit"
                className="btn-secondary inline-flex items-center gap-1.5 px-3 py-2 text-sm cursor-pointer"
                title={`Signed in as ${initialUserEmail ?? 'athlete'}`}
              >
                <LogOut className="h-4 w-4 text-ink-muted" />
                Sign out
              </button>
            </form>
          ) : (
            <a
              href="/login"
              className="btn-secondary inline-flex items-center gap-1.5 px-3.5 py-2 text-sm"
            >
              <LogIn className="h-4 w-4 text-ink-muted" />
              Sign in
            </a>
          )}
        </div>

        {/* Native HTML Mobile Menu (works reliably even if client JS is restricted) */}
        <details className="group md:hidden relative z-50">
          <summary
            aria-label="Toggle navigation menu"
            className="nav-summary inline-flex h-10 w-10 items-center justify-center rounded-lg border border-border bg-surface text-ink cursor-pointer touch-manipulation select-none hover:bg-surface-muted"
          >
            <Menu className="h-5 w-5 group-open:hidden" />
            <X className="hidden h-5 w-5 group-open:block" />
          </summary>

          <div className="absolute right-0 top-12 w-72 rounded-2xl border border-border bg-surface p-3 shadow-xl">
            <nav className="flex flex-col gap-1" aria-label="Mobile navigation">
              {visibleNavItems.map((item) => {
                const isActive =
                  item.href === '/' ? pathname === '/' : pathname.startsWith(item.href);
                const Icon = item.icon;
                return (
                  <a
                    key={item.href}
                    href={item.href}
                    className={`flex min-h-[44px] items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium touch-manipulation ${
                      isActive
                        ? 'bg-surface-muted text-ink font-semibold'
                        : 'text-ink-secondary hover:bg-surface-muted/70 hover:text-ink'
                    }`}
                  >
                    <Icon className={`h-4 w-4 ${isActive ? 'text-accent' : 'text-ink-muted'}`} />
                    {item.label}
                  </a>
                );
              })}
            </nav>

            <div className="mt-3 border-t border-border pt-3">
              {isSignedIn ? (
                <div className="space-y-2.5">
                  <a
                    href="/profile"
                    className="flex items-center gap-3 rounded-xl border border-border bg-canvas px-3 py-2.5 transition-colors hover:border-accent/40 touch-manipulation"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={avatarSrc}
                      alt={initialAthlete?.fullName ?? 'Athlete avatar'}
                      className="h-10 w-10 shrink-0 rounded-full border border-border-strong object-cover bg-surface-muted"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-bold text-ink">
                        {initialAthlete?.fullName ?? 'Runner'}
                      </p>
                      <p className="truncate text-[11px] text-ink-muted">
                        {initialAthlete?.subtitle || initialUserEmail}
                      </p>
                    </div>
                  </a>

                  <form action="/api/auth/logout" method="POST">
                    <button
                      type="submit"
                      className="btn-secondary flex min-h-[44px] w-full items-center justify-center gap-2 px-3 py-2 text-sm cursor-pointer touch-manipulation"
                    >
                      <LogOut className="h-4 w-4 text-ink-muted" />
                      Sign out
                    </button>
                  </form>
                </div>
              ) : (
                <a
                  href="/login"
                  className="btn-primary flex min-h-[44px] w-full items-center justify-center gap-2 py-2.5 text-sm touch-manipulation"
                >
                  <LogIn className="h-4 w-4" />
                  Sign in
                </a>
              )}
            </div>
          </div>
        </details>
      </div>
    </header>
  );
}
