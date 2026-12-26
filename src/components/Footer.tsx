import Link from 'next/link';

export function Footer() {
  return (
    <footer className="border-t border-border bg-surface mt-16">
      <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-8 text-sm text-ink-muted sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div className="flex flex-col gap-0.5">
          <span className="font-display text-base font-bold tracking-tight text-ink">
            Club<span className="text-accent">Stride</span>
          </span>
          <span className="text-xs text-ink-muted">Run Together. Rank Further.</span>
        </div>

        <nav className="flex flex-wrap items-center gap-5 text-xs font-medium text-ink-secondary">
          <Link href="/" className="hover:text-ink transition-colors">
            Dashboard
          </Link>
          <Link href="/leaderboards" className="hover:text-ink transition-colors">
            Leaderboards
          </Link>
          <Link href="/clubs" className="hover:text-ink transition-colors">
            Clubs
          </Link>
          <Link href="/log" className="hover:text-ink transition-colors">
            Log Run
          </Link>
          <Link href="/settings" className="hover:text-ink transition-colors">
            Settings
          </Link>
        </nav>

        <p className="text-xs text-ink-muted">
          Free-tier running club dashboard · Powered by Supabase
        </p>
      </div>
    </footer>
  );
}
