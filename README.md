# ClubStride — Run Together. Rank Further.

A free-tier running club dashboard built with **Next.js (App Router, Tailwind CSS, TypeScript)** and **Supabase**, designed to avoid Strava API limits completely.

## Features

- **Authentication (No Strava OAuth)**: Email/Password and Google Sign-In powered by Supabase Auth, automatically linked to the `athletes` table.
- **Club Management (Max 3 Clubs)**: Browse approved clubs, join/leave via `club_members` (enforced by the `enforce_max_3_clubs` trigger), and submit new club requests (`status = 'pending'`).
- **Hybrid Activity Logging**:
  - **Quick Manual Entry (Primary)**: Distance (km), Moving Time (`HH:MM:SS`), optional Elevation Gain (m), Activity Date, and optional Screenshot/Proof upload to Supabase Storage (`activity-proofs`).
  - **Batch `.fit` / `.gpx` Upload (Secondary)**: Drag-and-drop watch exports to parse distance, moving time, and elevation gain client-side and import into `activity_cache` / `monthly_stats`.
  - **Intervals.icu Sync Card**: Enter your Intervals.icu Athlete ID & API Key (for Garmin, COROS, Polar, and Suunto) and click **Sync Now** (`POST /api/intervals/sync`).
- **Global Leaderboards & Club Pages**:
  - Reads directly from `leaderboard_individual_yearly`, `leaderboard_individual_monthly`, `leaderboard_clubs_yearly`, and `leaderboard_clubs_monthly`.
  - `last_synced_at` status badges: **Green** (within 24h), **Yellow** (2–6 days ago), **Red** (over 7 days ago).
  - Club leaderboard toggle between **Total Mileage** and **Average per Member**, plus **Monthly / Yearly** timeframe filters.
  - Club detail page (`/clubs/[id]`) listing club members, yearly stats, and sync status.

## Setup

1. Install dependencies:
   ```bash
   npm install
   ```
2. Configure environment variables in `.env.local`:
   ```env
   NEXT_PUBLIC_SUPABASE_URL=https://your-project-ref.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=your-supabase-anon-key
   SUPABASE_SERVICE_ROLE_KEY=your-supabase-service-role-key
   ```
3. Run [`supabase/schema.sql`](supabase/schema.sql) in your Supabase SQL Editor to create all tables, triggers (`enforce_max_3_clubs`, `handle_new_user`), RLS policies, leaderboard views, and the `activity-proofs` storage bucket.
4. Start the development server:
   ```bash
   npm run dev
   ```
