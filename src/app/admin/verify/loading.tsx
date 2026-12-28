export default function AdminVerifyLoading() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 space-y-6 animate-pulse">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-2">
          <div className="h-3 w-28 rounded bg-surface-muted" />
          <div className="h-8 w-52 rounded-lg bg-surface-muted" />
          <div className="h-4 w-72 max-w-full rounded bg-surface-muted" />
        </div>
        <div className="h-8 w-24 rounded-full bg-surface-muted" />
      </div>
      {[1, 2].map((i) => (
        <div key={i} className="card-surface p-6 space-y-4">
          <div className="flex justify-between">
            <div className="h-6 w-40 rounded bg-surface-muted" />
            <div className="h-4 w-28 rounded bg-surface-muted" />
          </div>
          <div className="h-20 w-full rounded-xl bg-surface-muted/70" />
          <div className="grid grid-cols-2 gap-3">
            <div className="h-11 rounded-xl bg-surface-muted" />
            <div className="h-11 rounded-xl bg-surface-muted" />
          </div>
        </div>
      ))}
    </div>
  );
}
