'use client';

import { useEffect, useState } from 'react';
import { AlertTriangle, Trash2, Loader2, X, AlertCircle } from 'lucide-react';

export function DeleteAccountDangerZone() {
  const [open, setOpen] = useState(false);
  const [confirmText, setConfirmText] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isConfirmed = confirmText.trim() === 'DELETE';

  useEffect(() => {
    if (!open) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape' && !deleting) {
        setOpen(false);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, deleting]);

  function openModal() {
    setConfirmText('');
    setError(null);
    setOpen(true);
  }

  function closeModal() {
    if (deleting) return;
    setOpen(false);
    setError(null);
  }

  async function handleConfirmDelete() {
    if (!isConfirmed || deleting) return;
    setDeleting(true);
    setError(null);

    try {
      const res = await fetch('/api/account/delete', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ confirmation: confirmText.trim() }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string; success?: boolean };

      if (!res.ok) {
        setError(data.error || `Could not delete account (HTTP ${res.status}).`);
        setDeleting(false);
        return;
      }

      // Full navigation ensures server layout & auth cookies refresh cleanly
      window.location.assign('/?account_deleted=1');
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Network error while deleting your account. Please try again.'
      );
      setDeleting(false);
    }
  }

  return (
    <>
      <section className="rounded-2xl border border-red-200 bg-red-50/50 p-6 space-y-4">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <h2 className="flex items-center gap-2 font-display text-lg font-bold text-red-900">
              <AlertTriangle className="h-5 w-5 text-red-600" />
              Danger Zone
            </h2>
            <p className="text-sm text-red-800/90">
              Permanently delete your ClubStride account, all logged runs, club memberships, and profile data. This action cannot be undone.
            </p>
          </div>

          <button
            type="button"
            onClick={openModal}
            className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl bg-red-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-red-700 cursor-pointer touch-manipulation"
          >
            <Trash2 className="h-4 w-4" />
            Delete Account
          </button>
        </div>
      </section>

      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-account-title"
          onClick={closeModal}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-md rounded-2xl border border-border bg-surface p-6 shadow-2xl space-y-5"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-red-100 text-red-600">
                  <AlertTriangle className="h-5 w-5" />
                </div>
                <div>
                  <h3
                    id="delete-account-title"
                    className="font-display text-lg font-bold text-ink"
                  >
                    Delete Account?
                  </h3>
                  <p className="text-xs text-ink-muted">This action is permanent and irreversible.</p>
                </div>
              </div>
              <button
                type="button"
                onClick={closeModal}
                disabled={deleting}
                aria-label="Close delete account dialog"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-ink-muted hover:bg-surface-muted hover:text-ink cursor-pointer disabled:opacity-40"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-3 text-xs leading-relaxed text-red-900">
              All of your <strong>logged runs</strong>, <strong>monthly stats</strong>,{' '}
              <strong>club memberships</strong>, and <strong>profile data</strong> will be permanently deleted from ClubStride. You will be signed out immediately.
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="delete-confirm-input"
                className="block text-sm font-medium text-ink"
              >
                Type <span className="font-mono font-bold text-red-700">DELETE</span> to confirm
              </label>
              <input
                id="delete-confirm-input"
                type="text"
                autoComplete="off"
                autoFocus
                value={confirmText}
                onChange={(e) => setConfirmText(e.target.value)}
                disabled={deleting}
                placeholder="DELETE"
                className="input-field font-mono"
              />
            </div>

            {error && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                <span>{error}</span>
              </div>
            )}

            <div className="flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={closeModal}
                disabled={deleting}
                className="btn-secondary min-h-[42px] px-4 py-2 text-sm cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                disabled={!isConfirmed || deleting}
                className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-[10px] bg-red-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-red-700 cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
              >
                {deleting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Deleting...
                  </>
                ) : (
                  <>
                    <Trash2 className="h-4 w-4" />
                    Permanently Delete Account
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
