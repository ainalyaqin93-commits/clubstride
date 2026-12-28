import Link from 'next/link';
import {
  Users,
  Plus,
  MapPin,
  CheckCircle2,
  AlertCircle,
  ArrowRight,
  Clock,
  UserPlus,
  UserMinus,
  Search,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import { isSupabaseConfigured } from '@/lib/supabase/config';
import { SubmitButton } from '@/components/SubmitButton';
import type { Club } from '@/types/database';

export const dynamic = 'force-dynamic';

interface ClubWithCount extends Club {
  memberCount: number;
}

interface ClubsPageProps {
  searchParams: Promise<{
    q?: string;
    success?: string;
    error?: string;
  }>;
}

export default async function ClubsPage({ searchParams }: ClubsPageProps) {
  const params = await searchParams;
  const query = (params.q ?? '').trim();
  const successMessage = params.success ?? null;
  const errorMessage = params.error ?? null;
  const configured = isSupabaseConfigured();

  let userId: string | null = null;
  let approvedClubs: ClubWithCount[] = [];
  let myPendingClubs: Club[] = [];
  const joinedClubIds = new Set<string>();
  let fetchError: string | null = null;

  if (configured) {
    const supabase = await createClient();
    if (supabase) {
      const [
        {
          data: { user },
        },
        { data: clubRows, error: clubsErr },
        { data: memberRows, error: membersErr },
      ] = await Promise.all([
        supabase.auth.getUser(),
        supabase.from('clubs').select('*').order('name', { ascending: true }),
        supabase.from('club_members').select('club_id, athlete_id'),
      ]);
      userId = user?.id ?? null;

      if (clubsErr) {
        fetchError = clubsErr.message;
      } else if (membersErr) {
        fetchError = membersErr.message;
      } else {
        const countMap = new Map<string, number>();
        for (const m of memberRows ?? []) {
          countMap.set(m.club_id, (countMap.get(m.club_id) ?? 0) + 1);
          if (userId && m.athlete_id === userId) {
            joinedClubIds.add(m.club_id);
          }
        }

        const list: ClubWithCount[] = [];
        const pending: Club[] = [];
        for (const c of (clubRows ?? []) as Club[]) {
          const normalizedStatus = (c.status ?? '').toLowerCase();
          if (normalizedStatus === 'approved') {
            list.push({ ...c, memberCount: countMap.get(c.id) ?? 0 });
          } else if (normalizedStatus === 'pending' && userId && c.created_by === userId) {
            pending.push(c);
          }
        }

        approvedClubs = list;
        myPendingClubs = pending;
      }
    }
  }

  const filteredClubs = approvedClubs.filter((c) => {
    const q = query.toLowerCase();
    if (!q) return true;
    return (
      c.name.toLowerCase().includes(q) ||
      (c.city ?? '').toLowerCase().includes(q) ||
      (c.country ?? '').toLowerCase().includes(q)
    );
  });

  const joinedCount = joinedClubIds.size;

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 space-y-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight text-ink">
            Running Clubs
          </h1>
          <p className="mt-1.5 text-sm text-ink-secondary">
            Browse and join up to 3 clubs to represent on the global team leaderboards.
          </p>
        </div>

        <span
          className={`inline-flex w-fit items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold tabular-nums ${
            joinedCount >= 3
              ? 'border-amber-200 bg-amber-50 text-amber-800'
              : 'border-border bg-surface text-ink'
          }`}
        >
          <Users className="h-3.5 w-3.5 text-accent" />
          {joinedCount} / 3 Clubs Joined
        </span>
      </div>

      {successMessage && (
        <div
          role="status"
          className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
        >
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
          <span>{successMessage}</span>
        </div>
      )}

      {(errorMessage || fetchError) && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
          <span>{errorMessage ?? fetchError}</span>
        </div>
      )}

      {/* Native collapsible Request New Club Form (works without client JS) */}
      <details className="group card-surface overflow-hidden">
        <summary className="nav-summary flex cursor-pointer items-center justify-between px-5 py-4 font-display text-base font-bold text-ink touch-manipulation select-none hover:bg-surface-muted/40">
          <span className="inline-flex items-center gap-2">
            <Plus className="h-4 w-4 text-accent" />
            Request New Club
          </span>
          <span className="text-xs font-medium text-ink-muted group-open:hidden">
            Submit a club for approval
          </span>
          <span className="hidden text-xs font-medium text-ink-muted group-open:inline">
            Close
          </span>
        </summary>

        <form
          action="/api/clubs/request"
          method="POST"
          className="border-t border-border p-6 space-y-4"
        >
          <p className="text-xs text-ink-muted">
            New clubs are submitted with <code className="font-mono">status = &apos;pending&apos;</code> for review.
          </p>

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="clubName" className="mb-1.5 block text-sm font-medium text-ink">
                Club Name <span className="text-accent">*</span>
              </label>
              <input
                id="clubName"
                name="name"
                type="text"
                required
                minLength={3}
                placeholder="KL Sunrise Pacers"
                className="input-field"
              />
            </div>

            <div>
              <label htmlFor="clubCity" className="mb-1.5 block text-sm font-medium text-ink">
                City
              </label>
              <input
                id="clubCity"
                name="city"
                type="text"
                placeholder="Melaka"
                className="input-field"
              />
            </div>

            <div>
              <label htmlFor="clubCountry" className="mb-1.5 block text-sm font-medium text-ink">
                Country
              </label>
              <input
                id="clubCountry"
                name="country"
                type="text"
                placeholder="Malaysia"
                className="input-field"
              />
            </div>
          </div>

          <div>
            <label htmlFor="clubDesc" className="mb-1.5 block text-sm font-medium text-ink">
              Description
            </label>
            <textarea
              id="clubDesc"
              name="description"
              rows={2}
              placeholder="Weekly easy runs, tempo Tuesdays, and long Sunday loops."
              className="input-field resize-none"
            />
          </div>

          <div className="flex justify-end">
            <SubmitButton
              pendingText="Submitting..."
              className="btn-primary inline-flex min-h-[44px] items-center justify-center gap-2 px-5 py-2 text-sm cursor-pointer touch-manipulation disabled:opacity-60"
            >
              Submit Club Request
            </SubmitButton>
          </div>
        </form>
      </details>

      {/* Pending Club Requests */}
      {myPendingClubs.length > 0 && (
        <section className="space-y-3">
          <h2 className="flex items-center gap-2 font-display text-base font-bold text-ink">
            <Clock className="h-4 w-4 text-amber-600" />
            Your Pending Club Requests
          </h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {myPendingClubs.map((club) => (
              <div key={club.id} className="card-surface p-5 border-amber-200 bg-amber-50/40">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="font-display font-bold text-ink">{club.name}</h3>
                  <span className="rounded-full border border-amber-200 bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                    Pending
                  </span>
                </div>
                {(club.city || club.country) && (
                  <p className="mt-1 flex items-center gap-1 text-xs text-ink-muted">
                    <MapPin className="h-3 w-3" />
                    {[club.city, club.country].filter(Boolean).join(', ')}
                  </p>
                )}
                {club.description && (
                  <p className="mt-2 text-xs text-ink-secondary line-clamp-2">{club.description}</p>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Server-side Search Form */}
      <form action="/clubs" method="GET" className="flex max-w-md items-center gap-2">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
          <input
            type="search"
            name="q"
            defaultValue={query}
            placeholder="Search clubs by name or city..."
            className="input-field py-2 pl-9 text-sm"
          />
        </div>
        <button type="submit" className="btn-secondary px-3.5 py-2 text-sm cursor-pointer">
          Filter
        </button>
        {query && (
          <a href="/clubs" className="text-xs font-medium text-ink-muted hover:text-ink px-1">
            Clear
          </a>
        )}
      </form>

      {/* Club Cards (rendered directly in SSR HTML) */}
      {!configured ? (
        <div className="card-surface p-10 text-center space-y-2">
          <p className="font-display font-semibold text-ink">Connect Supabase to browse clubs</p>
          <p className="text-sm text-ink-muted">
            Configure <code className="font-mono">NEXT_PUBLIC_SUPABASE_URL</code> and{' '}
            <code className="font-mono">NEXT_PUBLIC_SUPABASE_ANON_KEY</code> in{' '}
            <code className="font-mono">.env.local</code> to load the <code className="font-mono">clubs</code> table.
          </p>
        </div>
      ) : filteredClubs.length === 0 ? (
        <div className="card-surface p-10 text-center space-y-2">
          <p className="font-display font-semibold text-ink">No approved clubs found</p>
          <p className="text-sm text-ink-muted">
            {query
              ? `No clubs match "${query}". Try a different search term.`
              : 'Submit a new club request above or ask an admin to approve pending clubs.'}
          </p>
        </div>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {filteredClubs.map((club) => {
            const isMember = joinedClubIds.has(club.id);
            return (
              <div key={club.id} className="card-surface flex flex-col justify-between p-5">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <Link
                      href={`/clubs/${club.id}`}
                      className="font-display text-lg font-bold text-ink hover:text-accent transition-colors"
                    >
                      {club.name}
                    </Link>
                    {isMember && (
                      <span className="shrink-0 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800">
                        Joined
                      </span>
                    )}
                  </div>

                  {(club.city || club.country) && (
                    <p className="mt-1 flex items-center gap-1 text-xs text-ink-muted">
                      <MapPin className="h-3.5 w-3.5" />
                      {[club.city, club.country].filter(Boolean).join(', ')}
                    </p>
                  )}

                  <p className="mt-3 text-sm text-ink-secondary line-clamp-2">
                    {club.description || 'Community running club on ClubStride.'}
                  </p>
                </div>

                <div className="mt-5 flex items-center justify-between border-t border-border pt-4">
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-muted tabular-nums">
                    <Users className="h-3.5 w-3.5" />
                    {club.memberCount} member{club.memberCount === 1 ? '' : 's'}
                  </span>

                  <div className="flex items-center gap-2">
                    <Link
                      href={`/clubs/${club.id}`}
                      className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-border text-ink-secondary hover:bg-surface-muted hover:text-ink"
                      title={`View ${club.name}`}
                    >
                      <ArrowRight className="h-4 w-4" />
                    </Link>

                    <form action="/api/clubs/membership" method="POST">
                      <input type="hidden" name="clubId" value={club.id} />
                      <input type="hidden" name="clubName" value={club.name} />
                      <input type="hidden" name="action" value={isMember ? 'leave' : 'join'} />
                      <input type="hidden" name="redirectTo" value="/clubs" />
                      {isMember ? (
                        <SubmitButton
                          pendingText="Leaving..."
                          className="btn-secondary inline-flex min-h-[36px] items-center gap-1 px-3 py-1.5 text-xs cursor-pointer touch-manipulation disabled:opacity-60"
                        >
                          <UserMinus className="h-3.5 w-3.5" />
                          Leave
                        </SubmitButton>
                      ) : (
                        <SubmitButton
                          pendingText="Joining..."
                          className="btn-primary inline-flex min-h-[36px] items-center gap-1 px-3 py-1.5 text-xs cursor-pointer touch-manipulation disabled:opacity-60"
                        >
                          <UserPlus className="h-3.5 w-3.5" />
                          Join
                        </SubmitButton>
                      )}
                    </form>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
