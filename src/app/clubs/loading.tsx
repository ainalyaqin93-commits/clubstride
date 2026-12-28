export default function ClubsLoading() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 space-y-8 animate-pulse">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-2">
          <div className="h-8 w-48 rounded-lg bg-surface-muted" />
          <div className="h-4 w-72 max-w-full rounded bg-surface-muted" />
        </div>
        <div className="h-8 w-36 rounded-full bg-surface-muted" />
      </div>
      <div className="h-14 w-full rounded-2xl bg-surface-muted/80" />
      <div className="h-10 w-full max-w-md rounded-xl bg-surface-muted" />
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {[1, 2, 3, 4].map((c) => (
          <div key={c} className="card-surface p-5 space-y-4">
            <div className="h-6 w-40 rounded bg-surface-muted" />
            <div className="h-3 w-28 rounded bg-surface-muted" />
            <div className="h-10 w-full rounded bg-surface-muted/70" />
            <div className="flex items-center justify-between pt-3 border-t border-border">
              <div className="h-4 w-20 rounded bg-surface-muted" />
              <div className="h-9 w-20 rounded-lg bg-surface-muted" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
