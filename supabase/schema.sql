-- =============================================================================
-- ClubStride Database Schema ("Run Together. Rank Further.")
-- Run this script in your Supabase SQL Editor.
-- =============================================================================

-- Enable UUID extension if not already enabled
create extension if not exists "pgcrypto";

-- -----------------------------------------------------------------------------
-- 1. Tables
-- -----------------------------------------------------------------------------

create table if not exists public.athletes (
  id uuid primary key references auth.users(id) on delete cascade,
  email text unique,
  full_name text not null default 'Runner',
  avatar_url text,
  bio text,
  city text,
  intervals_athlete_id text,
  intervals_api_key text,
  last_synced_at timestamptz,
  last_activity_date date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.clubs (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  slug text not null unique,
  description text,
  city text,
  country text,
  status text not null default 'pending' check (status in ('approved', 'pending', 'rejected')),
  created_by uuid references public.athletes(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.club_members (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null references public.clubs(id) on delete cascade,
  athlete_id uuid not null references public.athletes(id) on delete cascade,
  role text not null default 'member' check (role in ('member', 'captain')),
  joined_at timestamptz not null default now(),
  unique (club_id, athlete_id)
);

create table if not exists public.activity_cache (
  id uuid primary key default gen_random_uuid(),
  athlete_id uuid not null references public.athletes(id) on delete cascade,
  source text not null default 'manual' check (source in ('manual', 'gpx', 'fit', 'intervals')),
  title text,
  distance_km numeric(8, 2) not null check (distance_km > 0),
  moving_seconds integer not null check (moving_seconds > 0),
  elevation_gain_m numeric(8, 1) not null default 0 check (elevation_gain_m >= 0),
  activity_date date not null,
  proof_url text,
  external_id text,
  notes text,
  created_at timestamptz not null default now(),
  unique (athlete_id, source, external_id)
);

create table if not exists public.monthly_stats (
  id uuid primary key default gen_random_uuid(),
  athlete_id uuid not null references public.athletes(id) on delete cascade,
  year integer not null check (year >= 2000 and year <= 2100),
  month integer not null check (month >= 1 and month <= 12),
  total_distance_km numeric(10, 2) not null default 0,
  total_moving_seconds integer not null default 0,
  total_elevation_m numeric(10, 1) not null default 0,
  run_count integer not null default 0,
  updated_at timestamptz not null default now(),
  unique (athlete_id, year, month)
);

-- Helpful indexes
create index if not exists idx_club_members_athlete on public.club_members(athlete_id);
create index if not exists idx_club_members_club on public.club_members(club_id);
create index if not exists idx_activity_cache_athlete_date on public.activity_cache(athlete_id, activity_date desc);
create index if not exists idx_monthly_stats_period on public.monthly_stats(year, month);

-- -----------------------------------------------------------------------------
-- 2. Triggers & Functions
-- -----------------------------------------------------------------------------

-- Enforce a maximum of 3 clubs per athlete
create or replace function public.enforce_max_3_clubs_fn()
returns trigger
language plpgsql
as $$
declare
  current_count integer;
begin
  select count(*)
    into current_count
    from public.club_members
   where athlete_id = new.athlete_id;

  if current_count >= 3 then
    raise exception 'Athletes can join a maximum of 3 clubs.';
  end if;

  return new;
end;
$$;

drop trigger if exists enforce_max_3_clubs on public.club_members;
create trigger enforce_max_3_clubs
  before insert on public.club_members
  for each row
  execute function public.enforce_max_3_clubs_fn();

-- Automatically create an athlete row when a new auth user signs up
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into public.athletes (id, email, full_name, avatar_url)
  values (
    new.id,
    new.email,
    coalesce(
      new.raw_user_meta_data ->> 'full_name',
      new.raw_user_meta_data ->> 'name',
      split_part(coalesce(new.email, 'Runner'), '@', 1)
    ),
    new.raw_user_meta_data ->> 'avatar_url'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row
  execute function public.handle_new_user();

-- Keep updated_at fresh on athletes
create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists athletes_touch_updated_at on public.athletes;
create trigger athletes_touch_updated_at
  before update on public.athletes
  for each row
  execute function public.touch_updated_at();

-- -----------------------------------------------------------------------------
-- 3. Leaderboard Views
-- -----------------------------------------------------------------------------

create or replace view public.leaderboard_individual_yearly as
select
  row_number() over (order by coalesce(sum(ms.total_distance_km), 0) desc, coalesce(sum(ms.run_count), 0) desc) as rank,
  a.id as athlete_id,
  a.full_name,
  a.avatar_url,
  a.city,
  extract(year from current_date)::integer as year,
  round(coalesce(sum(ms.total_distance_km), 0)::numeric, 2) as total_distance_km,
  round((coalesce(sum(ms.total_moving_seconds), 0)::numeric / 3600.0), 2) as moving_hours,
  coalesce(sum(ms.total_elevation_m), 0)::numeric as total_elevation_m,
  coalesce(sum(ms.run_count), 0)::integer as run_count,
  a.last_synced_at,
  a.last_activity_date
from public.athletes a
left join public.monthly_stats ms
  on ms.athlete_id = a.id
 and ms.year = extract(year from current_date)::integer
group by a.id, a.full_name, a.avatar_url, a.city, a.last_synced_at, a.last_activity_date;

create or replace view public.leaderboard_individual_monthly as
select
  row_number() over (order by coalesce(sum(ms.total_distance_km), 0) desc, coalesce(sum(ms.run_count), 0) desc) as rank,
  a.id as athlete_id,
  a.full_name,
  a.avatar_url,
  a.city,
  extract(year from current_date)::integer as year,
  extract(month from current_date)::integer as month,
  round(coalesce(sum(ms.total_distance_km), 0)::numeric, 2) as total_distance_km,
  round((coalesce(sum(ms.total_moving_seconds), 0)::numeric / 3600.0), 2) as moving_hours,
  coalesce(sum(ms.total_elevation_m), 0)::numeric as total_elevation_m,
  coalesce(sum(ms.run_count), 0)::integer as run_count,
  a.last_synced_at,
  a.last_activity_date
from public.athletes a
left join public.monthly_stats ms
  on ms.athlete_id = a.id
 and ms.year = extract(year from current_date)::integer
 and ms.month = extract(month from current_date)::integer
group by a.id, a.full_name, a.avatar_url, a.city, a.last_synced_at, a.last_activity_date;

create or replace view public.leaderboard_clubs_yearly as
with club_totals as (
  select
    c.id as club_id,
    c.name as club_name,
    c.slug,
    c.city,
    c.country,
    count(distinct cm.athlete_id)::integer as member_count,
    round(coalesce(sum(ms.total_distance_km), 0)::numeric, 2) as total_distance_km,
    round((coalesce(sum(ms.total_moving_seconds), 0)::numeric / 3600.0), 2) as total_moving_hours,
    coalesce(sum(ms.run_count), 0)::integer as total_runs
  from public.clubs c
  left join public.club_members cm on cm.club_id = c.id
  left join public.monthly_stats ms
    on ms.athlete_id = cm.athlete_id
   and ms.year = extract(year from current_date)::integer
  where c.status = 'approved'
  group by c.id, c.name, c.slug, c.city, c.country
)
select
  row_number() over (order by total_distance_km desc, member_count desc) as rank,
  club_id,
  club_name,
  slug,
  city,
  country,
  extract(year from current_date)::integer as year,
  member_count,
  total_distance_km,
  case
    when member_count > 0 then round((total_distance_km / member_count)::numeric, 2)
    else 0::numeric
  end as avg_distance_per_member,
  total_moving_hours,
  total_runs
from club_totals;

create or replace view public.leaderboard_clubs_monthly as
with club_totals as (
  select
    c.id as club_id,
    c.name as club_name,
    c.slug,
    c.city,
    c.country,
    count(distinct cm.athlete_id)::integer as member_count,
    round(coalesce(sum(ms.total_distance_km), 0)::numeric, 2) as total_distance_km,
    round((coalesce(sum(ms.total_moving_seconds), 0)::numeric / 3600.0), 2) as total_moving_hours,
    coalesce(sum(ms.run_count), 0)::integer as total_runs
  from public.clubs c
  left join public.club_members cm on cm.club_id = c.id
  left join public.monthly_stats ms
    on ms.athlete_id = cm.athlete_id
   and ms.year = extract(year from current_date)::integer
   and ms.month = extract(month from current_date)::integer
  where c.status = 'approved'
  group by c.id, c.name, c.slug, c.city, c.country
)
select
  row_number() over (order by total_distance_km desc, member_count desc) as rank,
  club_id,
  club_name,
  slug,
  city,
  country,
  extract(year from current_date)::integer as year,
  extract(month from current_date)::integer as month,
  member_count,
  total_distance_km,
  case
    when member_count > 0 then round((total_distance_km / member_count)::numeric, 2)
    else 0::numeric
  end as avg_distance_per_member,
  total_moving_hours,
  total_runs
from club_totals;

-- -----------------------------------------------------------------------------
-- 4. Row Level Security (RLS)
-- -----------------------------------------------------------------------------

alter table public.athletes enable row level security;
alter table public.clubs enable row level security;
alter table public.club_members enable row level security;
alter table public.activity_cache enable row level security;
alter table public.monthly_stats enable row level security;

-- Athletes: public read of profile/sync stats, self insert/update
create policy "Public athletes are viewable by everyone"
  on public.athletes for select
  using (true);

create policy "Athletes can insert their own profile"
  on public.athletes for insert
  with check (auth.uid() = id);

create policy "Athletes can update their own profile"
  on public.athletes for update
  using (auth.uid() = id);

-- Clubs: approved clubs viewable by everyone; creators see their own pending requests
create policy "Approved clubs are viewable by everyone"
  on public.clubs for select
  using (status = 'approved' or created_by = auth.uid());

create policy "Authenticated athletes can request new clubs"
  on public.clubs for insert
  with check (auth.uid() = created_by and status = 'pending');

-- Club members: viewable by everyone; self join/leave
create policy "Club memberships are viewable by everyone"
  on public.club_members for select
  using (true);

create policy "Athletes can join clubs"
  on public.club_members for insert
  with check (auth.uid() = athlete_id);

create policy "Athletes can leave clubs"
  on public.club_members for delete
  using (auth.uid() = athlete_id);

-- Activity cache: viewable by owner (and readable for club audits if needed)
create policy "Athletes can view their own activities"
  on public.activity_cache for select
  using (auth.uid() = athlete_id);

create policy "Athletes can insert their own activities"
  on public.activity_cache for insert
  with check (auth.uid() = athlete_id);

create policy "Athletes can delete their own activities"
  on public.activity_cache for delete
  using (auth.uid() = athlete_id);

-- Monthly stats: viewable by everyone for leaderboards; self insert/update
create policy "Monthly stats are viewable by everyone"
  on public.monthly_stats for select
  using (true);

create policy "Athletes can insert their own monthly stats"
  on public.monthly_stats for insert
  with check (auth.uid() = athlete_id);

create policy "Athletes can update their own monthly stats"
  on public.monthly_stats for update
  using (auth.uid() = athlete_id);

-- -----------------------------------------------------------------------------
-- 5. Storage Bucket for Activity Proof Screenshots
-- -----------------------------------------------------------------------------
-- Create a public bucket named `activity-proofs` in Supabase Storage:
insert into storage.buckets (id, name, public)
values ('activity-proofs', 'activity-proofs', true)
on conflict (id) do nothing;

create policy "Proof images are publicly readable"
  on storage.objects for select
  using (bucket_id = 'activity-proofs');

create policy "Authenticated athletes can upload proof images"
  on storage.objects for insert
  with check (bucket_id = 'activity-proofs' and auth.role() = 'authenticated');

-- -----------------------------------------------------------------------------
-- 6. Explicit Role Grants (Required for PostgREST / Publishable & Secret Keys)
-- -----------------------------------------------------------------------------

grant usage on schema public to anon, authenticated, service_role;

-- Public read access for leaderboards, clubs, rosters, and athlete profiles
grant select on table
  public.athletes,
  public.clubs,
  public.club_members,
  public.monthly_stats
to anon, authenticated;

grant select on table
  public.leaderboard_individual_yearly,
  public.leaderboard_individual_monthly,
  public.leaderboard_clubs_yearly,
  public.leaderboard_clubs_monthly
to anon, authenticated, service_role;

-- Authenticated athlete write access (still guarded by RLS policies above)
grant insert, update on table public.athletes to authenticated;
grant insert on table public.clubs to authenticated;
grant insert, delete on table public.club_members to authenticated;
grant select, insert, delete on table public.activity_cache to authenticated;
grant insert, update on table public.monthly_stats to authenticated;

-- Service role full access
grant all privileges on table
  public.athletes,
  public.clubs,
  public.club_members,
  public.activity_cache,
  public.monthly_stats
to service_role;

grant usage, select on all sequences in schema public to anon, authenticated, service_role;

