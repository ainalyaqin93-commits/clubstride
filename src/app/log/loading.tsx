export default function LogLoading() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 space-y-6 animate-pulse">
      <div className="space-y-2">
        <div className="h-8 w-44 rounded-lg bg-surface-muted" />
        <div className="h-4 w-80 max-w-full rounded bg-surface-muted" />
      </div>
      <div className="h-12 w-72 rounded-xl bg-surface-muted" />
      <div className="card-surface p-6 sm:p-8 space-y-5">
        <div className="h-28 w-full rounded-xl bg-surface-muted/70" />
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="h-11 rounded-xl bg-surface-muted" />
          <div className="h-11 rounded-xl bg-surface-muted" />
          <div className="h-11 rounded-xl bg-surface-muted" />
          <div className="h-11 rounded-xl bg-surface-muted" />
        </div>
        <div className="h-11 w-40 rounded-xl bg-surface-muted ml-auto" />
      </div>
    </div>
  );
}
