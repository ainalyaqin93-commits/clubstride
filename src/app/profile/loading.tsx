export default function ProfileLoading() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 space-y-6 animate-pulse">
      <div className="card-surface overflow-hidden">
        <div className="h-24 bg-surface-muted" />
        <div className="px-6 pb-6">
          <div className="-mt-12 h-24 w-24 rounded-full border-4 border-surface bg-surface-muted" />
          <div className="mt-3 h-7 w-48 rounded bg-surface-muted" />
          <div className="mt-2 h-4 w-64 rounded bg-surface-muted/70" />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="card-surface p-4 space-y-2">
            <div className="h-3 w-20 rounded bg-surface-muted" />
            <div className="h-7 w-16 rounded bg-surface-muted" />
          </div>
        ))}
      </div>
      <div className="card-surface p-6 space-y-4">
        <div className="h-5 w-44 rounded bg-surface-muted" />
        <div className="grid grid-cols-5 gap-2.5 sm:grid-cols-10">
          {Array.from({ length: 10 }).map((_, i) => (
            <div key={i} className="aspect-square rounded-full bg-surface-muted" />
          ))}
        </div>
      </div>
    </div>
  );
}
