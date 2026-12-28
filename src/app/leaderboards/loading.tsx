export default function LeaderboardsLoading() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 space-y-6 animate-pulse">
      <div className="space-y-2">
        <div className="h-8 w-56 rounded-lg bg-surface-muted" />
        <div className="h-4 w-80 max-w-full rounded bg-surface-muted" />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-2">
          <div className="h-10 w-44 rounded-xl bg-surface-muted" />
          <div className="h-10 w-36 rounded-xl bg-surface-muted" />
        </div>
        <div className="h-10 w-64 rounded-xl bg-surface-muted" />
      </div>
      <div className="card-surface p-4 space-y-3">
        {[1, 2, 3, 4, 5, 6].map((r) => (
          <div key={r} className="h-12 w-full rounded-lg bg-surface-muted/70" />
        ))}
      </div>
    </div>
  );
}
