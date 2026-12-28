'use client';

import { useEffect, useState } from 'react';
import {
  Camera,
  Check,
  Footprints,
  Trophy,
  EyeOff,
  Save,
  User,
  MapPin,
} from 'lucide-react';
import { DEFAULT_AVATARS } from '@/lib/avatars';
import { SubmitButton } from '@/components/SubmitButton';
import type { Athlete } from '@/types/database';

interface ProfileFormClientProps {
  athlete: Athlete;
}

export function ProfileFormClient({ athlete }: ProfileFormClientProps) {
  const initialAvatar = athlete.avatar_url || DEFAULT_AVATARS[0].src;
  const [selectedDefault, setSelectedDefault] = useState<string>(
    DEFAULT_AVATARS.some((a) => a.src === initialAvatar) ? initialAvatar : ''
  );
  const [previewUrl, setPreviewUrl] = useState<string>(initialAvatar);
  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  const [uploadedFileName, setUploadedFileName] = useState<string | null>(null);
  const [useNickname, setUseNickname] = useState<boolean>(
    Boolean(athlete.use_nickname_on_leaderboard)
  );

  useEffect(() => {
    return () => {
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
      }
    };
  }, [objectUrl]);

  function handleAvatarFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0] ?? null;
    if (objectUrl) {
      URL.revokeObjectURL(objectUrl);
      setObjectUrl(null);
    }
    if (!file) {
      setUploadedFileName(null);
      return;
    }
    const nextUrl = URL.createObjectURL(file);
    setObjectUrl(nextUrl);
    setPreviewUrl(nextUrl);
    setUploadedFileName(file.name);
    setSelectedDefault('');
  }

  function handleSelectDefaultAvatar(src: string) {
    if (objectUrl) {
      URL.revokeObjectURL(objectUrl);
      setObjectUrl(null);
    }
    setUploadedFileName(null);
    setSelectedDefault(src);
    setPreviewUrl(src);
  }

  return (
    <form
      action="/api/profile"
      method="POST"
      encType="multipart/form-data"
      className="space-y-6"
    >
      <input type="hidden" name="selectedAvatar" value={selectedDefault} />

      {/* Avatar Upload & 10 Default Running Avatars */}
      <section className="card-surface p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
          <div>
            <h2 className="font-display text-lg font-bold text-ink">Profile Photo &amp; Avatars</h2>
            <p className="text-xs text-ink-muted">
              Upload a custom photo or pick one of 10 ClubStride running avatars.
            </p>
          </div>
        </div>

        <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
          <div className="relative mx-auto h-24 w-24 shrink-0 overflow-hidden rounded-full border-2 border-border-strong bg-surface-muted sm:mx-0">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={previewUrl}
              alt="Selected athlete avatar preview"
              className="h-full w-full object-cover"
            />
          </div>

          <div className="flex-1 space-y-2">
            <label
              htmlFor="avatar-upload"
              className="relative z-10 flex min-h-[76px] w-full cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-border-strong bg-canvas px-4 py-3 text-center transition-colors hover:border-ink/40 touch-manipulation"
            >
              <input
                id="avatar-upload"
                name="avatarFile"
                type="file"
                accept="image/*"
                onChange={handleAvatarFileChange}
                className="absolute inset-0 z-20 h-full w-full cursor-pointer opacity-0"
              />
              <Camera className="mb-1 h-5 w-5 text-accent" />
              <span className="text-sm font-semibold text-ink">
                {uploadedFileName ? uploadedFileName : 'Tap to upload custom photo'}
              </span>
              <span className="text-[11px] text-ink-muted">
                PNG, JPG, or WebP · Max 5 MB
              </span>
            </label>
          </div>
        </div>

        <div className="space-y-2.5">
          <p className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
            Or choose a default running avatar
          </p>
          <div className="grid grid-cols-5 gap-2.5 sm:grid-cols-10">
            {DEFAULT_AVATARS.map((avatar) => {
              const isSelected = !uploadedFileName && selectedDefault === avatar.src;
              return (
                <button
                  key={avatar.id}
                  type="button"
                  onClick={() => handleSelectDefaultAvatar(avatar.src)}
                  title={avatar.label}
                  aria-label={`Select ${avatar.label} avatar`}
                  aria-pressed={isSelected}
                  className={`relative aspect-square overflow-hidden rounded-full border-2 p-0.5 transition-all cursor-pointer touch-manipulation ${
                    isSelected
                      ? 'border-accent ring-2 ring-accent/25 scale-105'
                      : 'border-border hover:border-ink/40'
                  }`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={avatar.src}
                    alt={avatar.label}
                    className="h-full w-full rounded-full object-cover"
                  />
                  {isSelected && (
                    <span className="absolute bottom-0 right-0 flex h-4 w-4 items-center justify-center rounded-full bg-accent text-white shadow">
                      <Check className="h-2.5 w-2.5" strokeWidth={3} />
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Basic Info */}
      <section className="card-surface p-6 space-y-5">
        <div className="flex items-center gap-2 border-b border-border pb-3">
          <User className="h-5 w-5 text-accent" />
          <h2 className="font-display text-lg font-bold text-ink">Athlete Details</h2>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="fullName" className="mb-1.5 block text-sm font-medium text-ink">
              Full Name
            </label>
            <input
              id="fullName"
              name="fullName"
              type="text"
              defaultValue={athlete.full_name ?? ''}
              placeholder="Alex Rivera"
              className="input-field"
            />
          </div>

          <div>
            <label
              htmlFor="location"
              className="mb-1.5 flex items-center gap-1.5 text-sm font-medium text-ink"
            >
              <MapPin className="h-4 w-4 text-ink-muted" />
              Location (City / State)
            </label>
            <input
              id="location"
              name="location"
              type="text"
              defaultValue={athlete.location ?? athlete.city ?? ''}
              placeholder="Melaka, Malaysia"
              className="input-field"
            />
          </div>

          <div>
            <label htmlFor="gender" className="mb-1.5 block text-sm font-medium text-ink">
              Gender <span className="text-xs font-normal text-ink-muted">(optional)</span>
            </label>
            <select
              id="gender"
              name="gender"
              defaultValue={athlete.gender ?? ''}
              className="input-field"
            >
              <option value="">Prefer not to say</option>
              <option value="Male">Male</option>
              <option value="Female">Female</option>
              <option value="Non-binary">Non-binary</option>
            </select>
          </div>

          <div>
            <label htmlFor="weightKg" className="mb-1.5 block text-sm font-medium text-ink">
              Weight (kg) <span className="text-xs font-normal text-ink-muted">(optional)</span>
            </label>
            <input
              id="weightKg"
              name="weightKg"
              type="number"
              step="0.1"
              min="20"
              max="300"
              defaultValue={athlete.weight_kg ?? ''}
              placeholder="68.5"
              className="input-field tabular-nums"
            />
          </div>
        </div>

        <div>
          <label htmlFor="bio" className="mb-1.5 block text-sm font-medium text-ink">
            Bio
          </label>
          <textarea
            id="bio"
            name="bio"
            rows={3}
            defaultValue={athlete.bio ?? ''}
            placeholder="Morning park loops, chasing a sub-25 5K, and post-run kopi."
            className="input-field resize-none"
          />
        </div>
      </section>

      {/* Personal Bests & Primary Running Shoes */}
      <section className="card-surface p-6 space-y-5">
        <div className="flex items-center gap-2 border-b border-border pb-3">
          <Trophy className="h-5 w-5 text-accent" />
          <div>
            <h2 className="font-display text-lg font-bold text-ink">Personal Bests &amp; Gear</h2>
            <p className="text-xs text-ink-muted">
              Track your PB times or target goals and log your primary running shoe rotation.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <div>
            <label htmlFor="pb5k" className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-ink-muted">
              5K PB
            </label>
            <input
              id="pb5k"
              name="pb5k"
              type="text"
              defaultValue={athlete.pb_5k ?? ''}
              placeholder="00:24:30"
              className="input-field tabular-nums text-sm"
            />
          </div>

          <div>
            <label htmlFor="pb10k" className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-ink-muted">
              10K PB
            </label>
            <input
              id="pb10k"
              name="pb10k"
              type="text"
              defaultValue={athlete.pb_10k ?? ''}
              placeholder="00:52:00"
              className="input-field tabular-nums text-sm"
            />
          </div>

          <div>
            <label htmlFor="pbHm" className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-ink-muted">
              Half Marathon
            </label>
            <input
              id="pbHm"
              name="pbHm"
              type="text"
              defaultValue={athlete.pb_hm ?? ''}
              placeholder="01:55:00"
              className="input-field tabular-nums text-sm"
            />
          </div>

          <div>
            <label htmlFor="pbFm" className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-ink-muted">
              Marathon
            </label>
            <input
              id="pbFm"
              name="pbFm"
              type="text"
              defaultValue={athlete.pb_fm ?? ''}
              placeholder="04:10:00"
              className="input-field tabular-nums text-sm"
            />
          </div>
        </div>

        <div className="grid gap-4 border-t border-border pt-4 sm:grid-cols-3">
          <div className="sm:col-span-2">
            <label
              htmlFor="primaryShoe"
              className="mb-1.5 flex items-center gap-1.5 text-sm font-medium text-ink"
            >
              <Footprints className="h-4 w-4 text-ink-muted" />
              Primary Running Shoes
            </label>
            <input
              id="primaryShoe"
              name="primaryShoe"
              type="text"
              defaultValue={athlete.primary_shoe ?? ''}
              placeholder="e.g., ASICS Novablast 4 / Nike Pegasus 41"
              className="input-field"
            />
          </div>

          <div>
            <label htmlFor="primaryShoeKm" className="mb-1.5 block text-sm font-medium text-ink">
              Shoe Mileage (km)
            </label>
            <input
              id="primaryShoeKm"
              name="primaryShoeKm"
              type="number"
              step="0.1"
              min="0"
              defaultValue={athlete.primary_shoe_km ?? 0}
              placeholder="120.0"
              className="input-field tabular-nums"
            />
          </div>
        </div>
      </section>

      {/* Privacy / Display Settings */}
      <section className="card-surface p-6 space-y-4">
        <div className="flex items-center gap-2 border-b border-border pb-3">
          <EyeOff className="h-5 w-5 text-accent" />
          <div>
            <h2 className="font-display text-lg font-bold text-ink">Leaderboard Privacy &amp; Display</h2>
            <p className="text-xs text-ink-muted">
              Choose whether to display your full name or a short nickname on public leaderboards.
            </p>
          </div>
        </div>

        <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-border bg-canvas/70 p-4">
          <input
            type="checkbox"
            name="useNicknameOnLeaderboard"
            checked={useNickname}
            onChange={(e) => setUseNickname(e.target.checked)}
            className="mt-0.5 h-4 w-4 rounded border-border-strong accent-[#e84a27]"
          />
          <div className="text-sm">
            <span className="font-semibold text-ink">Show nickname instead of full name</span>
            <p className="text-xs text-ink-secondary">
              Hide your full name on public club and global leaderboards.
            </p>
          </div>
        </label>

        <div>
          <label
            htmlFor="leaderboardDisplayName"
            className="mb-1.5 block text-sm font-medium text-ink"
          >
            Public Nickname / Display Name
          </label>
          <input
            id="leaderboardDisplayName"
            name="leaderboardDisplayName"
            type="text"
            defaultValue={athlete.leaderboard_display_name ?? ''}
            placeholder="e.g., NightPacer"
            className="input-field"
          />
        </div>
      </section>

      <div className="flex justify-end">
        <SubmitButton
          pendingText="Saving profile..."
          className="btn-primary inline-flex min-h-[46px] items-center justify-center gap-2 px-7 py-2.5 text-sm cursor-pointer touch-manipulation disabled:opacity-60"
        >
          <Save className="h-4 w-4" />
          Save Profile
        </SubmitButton>
      </div>
    </form>
  );
}
