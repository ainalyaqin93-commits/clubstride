export default function HomeLoading() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 space-y-10 animate-pulse">
      <div className="h-[340px] sm:h-[380px] w-full rounded-2xl bg-surface-muted border border-border" />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="card-surface p-5 space-y-3">
            <div className="h-3 w-24 rounded bg-surface-muted" />
            <div className="h-8 w-20 rounded bg-surface-muted" />
            <div className="h-3 w-32 rounded bg-surface-muted" />
          </div>
        ))}
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        {[1, 2].map((i) => (
          <div key={i} className="card-surface p-5 space-y-4">
            <div className="h-5 w-44 rounded bg-surface-muted" />
            {[1, 2, 3, 4].map((r) => (
              <div key={r} className="h-10 w-full rounded-lg bg-surface-muted/70" />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
