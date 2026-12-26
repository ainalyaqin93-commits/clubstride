-- =============================================================================
-- ClubStride Migration: Lightweight Activity Verification System
-- Run this snippet in your Supabase SQL Editor.
-- =============================================================================

-- 1. Add verification_status column to activity_cache
alter table public.activity_cache
  add column if not exists verification_status text not null default 'verified'
  check (verification_status in ('pending', 'verified', 'rejected'));

alter table public.activity_cache
  add column if not exists reviewed_at timestamptz;

alter table public.activity_cache
  add column if not exists verification_note text;

create index if not exists idx_activity_cache_verification_status
  on public.activity_cache(verification_status, created_at desc);

-- Ensure authenticated users can update their own proof rows if needed, and service_role has full access
grant select, insert, delete on table public.activity_cache to authenticated;
grant all privileges on table public.activity_cache to service_role;

-- 2. Recreate all 4 leaderboard views so official totals reflect 'verified' runs
--    and expose pending_run_count / pending_runs for UI badges.

drop view if exists public.leaderboard_individual_yearly;
create view public.leaderboard_individual_yearly as
select
  row_number() over (
    order by coalesce(sum(case when ac.verification_status = 'verified' then ac.distance_km else 0 end), 0) desc,
             coalesce(count(*) filter (where ac.verification_status = 'verified'), 0) desc
  ) as rank,
  a.id as athlete_id,
  a.full_name,
  a.avatar_url,
  a.city,
  extract(year from current_date)::integer as year,
  round(coalesce(sum(case when ac.verification_status = 'verified' then ac.distance_km else 0 end), 0)::numeric, 2) as total_distance_km,
  round((coalesce(sum(case when ac.verification_status = 'verified' then ac.moving_seconds else 0 end), 0)::numeric / 3600.0), 2) as moving_hours,
  coalesce(sum(case when ac.verification_status = 'verified' then ac.elevation_gain_m else 0 end), 0)::numeric as total_elevation_m,
  coalesce(count(*) filter (where ac.verification_status = 'verified'), 0)::integer as run_count,
  coalesce(count(*) filter (where ac.verification_status = 'pending'), 0)::integer as pending_run_count,
  a.last_synced_at,
  a.last_activity_date
from public.athletes a
left join public.activity_cache ac
  on ac.athlete_id = a.id
 and extract(year from ac.activity_date)::integer = extract(year from current_date)::integer
group by a.id, a.full_name, a.avatar_url, a.city, a.last_synced_at, a.last_activity_date;

drop view if exists public.leaderboard_individual_monthly;
create view public.leaderboard_individual_monthly as
select
  row_number() over (
    order by coalesce(sum(case when ac.verification_status = 'verified' then ac.distance_km else 0 end), 0) desc,
             coalesce(count(*) filter (where ac.verification_status = 'verified'), 0) desc
  ) as rank,
  a.id as athlete_id,
  a.full_name,
  a.avatar_url,
  a.city,
  extract(year from current_date)::integer as year,
  extract(month from current_date)::integer as month,
  round(coalesce(sum(case when ac.verification_status = 'verified' then ac.distance_km else 0 end), 0)::numeric, 2) as total_distance_km,
  round((coalesce(sum(case when ac.verification_status = 'verified' then ac.moving_seconds else 0 end), 0)::numeric / 3600.0), 2) as moving_hours,
  coalesce(sum(case when ac.verification_status = 'verified' then ac.elevation_gain_m else 0 end), 0)::numeric as total_elevation_m,
  coalesce(count(*) filter (where ac.verification_status = 'verified'), 0)::integer as run_count,
  coalesce(count(*) filter (where ac.verification_status = 'pending'), 0)::integer as pending_run_count,
  a.last_synced_at,
  a.last_activity_date
from public.athletes a
left join public.activity_cache ac
  on ac.athlete_id = a.id
 and extract(year from ac.activity_date)::integer = extract(year from current_date)::integer
 and extract(month from ac.activity_date)::integer = extract(month from current_date)::integer
group by a.id, a.full_name, a.avatar_url, a.city, a.last_synced_at, a.last_activity_date;

drop view if exists public.leaderboard_clubs_yearly;
create view public.leaderboard_clubs_yearly as
with club_totals as (
  select
    c.id as club_id,
    c.name as club_name,
    c.slug,
    c.city,
    c.country,
    count(distinct cm.athlete_id)::integer as member_count,
    round(coalesce(sum(case when ac.verification_status = 'verified' then ac.distance_km else 0 end), 0)::numeric, 2) as total_distance_km,
    round((coalesce(sum(case when ac.verification_status = 'verified' then ac.moving_seconds else 0 end), 0)::numeric / 3600.0), 2) as total_moving_hours,
    coalesce(count(*) filter (where ac.verification_status = 'verified'), 0)::integer as total_runs,
    coalesce(count(*) filter (where ac.verification_status = 'pending'), 0)::integer as pending_runs
  from public.clubs c
  left join public.club_members cm on cm.club_id = c.id
  left join public.activity_cache ac
    on ac.athlete_id = cm.athlete_id
   and extract(year from ac.activity_date)::integer = extract(year from current_date)::integer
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
  total_runs,
  pending_runs
from club_totals;

drop view if exists public.leaderboard_clubs_monthly;
create view public.leaderboard_clubs_monthly as
with club_totals as (
  select
    c.id as club_id,
    c.name as club_name,
    c.slug,
    c.city,
    c.country,
    count(distinct cm.athlete_id)::integer as member_count,
    round(coalesce(sum(case when ac.verification_status = 'verified' then ac.distance_km else 0 end), 0)::numeric, 2) as total_distance_km,
    round((coalesce(sum(case when ac.verification_status = 'verified' then ac.moving_seconds else 0 end), 0)::numeric / 3600.0), 2) as total_moving_hours,
    coalesce(count(*) filter (where ac.verification_status = 'verified'), 0)::integer as total_runs,
    coalesce(count(*) filter (where ac.verification_status = 'pending'), 0)::integer as pending_runs
  from public.clubs c
  left join public.club_members cm on cm.club_id = c.id
  left join public.activity_cache ac
    on ac.athlete_id = cm.athlete_id
   and extract(year from ac.activity_date)::integer = extract(year from current_date)::integer
   and extract(month from ac.activity_date)::integer = extract(month from current_date)::integer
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
  total_runs,
  pending_runs
from club_totals;

-- Grant read access on recreated views
grant select on table
  public.leaderboard_individual_yearly,
  public.leaderboard_individual_monthly,
  public.leaderboard_clubs_yearly,
  public.leaderboard_clubs_monthly
to anon, authenticated, service_role;
