-- =============================================================================
-- ClubStride Migration: Athlete Profile Fields & Public Avatars Storage Bucket
-- Note: ClubStride stores athlete records in public.athletes.
-- Run this script in your Supabase SQL Editor.
-- =============================================================================

alter table public.athletes
  add column if not exists avatar_url text,
  add column if not exists bio text,
  add column if not exists location text,
  add column if not exists gender text,
  add column if not exists weight_kg numeric(5, 1),
  add column if not exists primary_shoe text,
  add column if not exists primary_shoe_km numeric(7, 1) default 0,
  add column if not exists pb_5k text,
  add column if not exists pb_10k text,
  add column if not exists pb_hm text,
  add column if not exists pb_fm text,
  add column if not exists leaderboard_display_name text,
  add column if not exists use_nickname_on_leaderboard boolean not null default false;

-- Create the public `avatars` storage bucket for custom profile photos
insert into storage.buckets (id, name, public)
values ('avatars', 'avatars', true)
on conflict (id) do nothing;

-- Drop existing policies safely before recreating so the migration is idempotent
drop policy if exists "Avatars are publicly readable" on storage.objects;
create policy "Avatars are publicly readable"
  on storage.objects for select
  using (bucket_id = 'avatars');

drop policy if exists "Authenticated athletes can upload avatars" on storage.objects;
create policy "Authenticated athletes can upload avatars"
  on storage.objects for insert
  with check (bucket_id = 'avatars' and auth.role() = 'authenticated');

drop policy if exists "Authenticated athletes can update own avatars" on storage.objects;
create policy "Authenticated athletes can update own avatars"
  on storage.objects for update
  using (bucket_id = 'avatars' and auth.role() = 'authenticated');

-- Ensure athletes table permissions remain properly granted
grant select on table public.athletes to anon, authenticated;
grant insert, update on table public.athletes to authenticated;
grant all privileges on table public.athletes to service_role;
