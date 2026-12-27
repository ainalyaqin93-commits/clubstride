export type ActivitySource = 'manual' | 'gpx' | 'fit' | 'intervals';
export type VerificationStatus = 'pending' | 'verified' | 'rejected';
export type ClubStatus = 'approved' | 'pending' | 'rejected';

export interface Athlete {
  id: string;
  email: string | null;
  full_name: string;
  avatar_url: string | null;
  bio: string | null;
  city: string | null;
  location?: string | null;
  gender?: string | null;
  weight_kg?: number | null;
  primary_shoe?: string | null;
  primary_shoe_km?: number | null;
  pb_5k?: string | null;
  pb_10k?: string | null;
  pb_hm?: string | null;
  pb_fm?: string | null;
  leaderboard_display_name?: string | null;
  use_nickname_on_leaderboard?: boolean;
  intervals_athlete_id: string | null;
  intervals_api_key: string | null;
  last_synced_at: string | null;
  last_activity_date: string | null;
  created_at: string;
  updated_at: string;
}

export interface Club {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  city: string | null;
  country: string | null;
  status: ClubStatus;
  created_by: string | null;
  created_at: string;
}

export interface ClubMember {
  id: string;
  club_id: string;
  athlete_id: string;
  role: 'member' | 'captain';
  joined_at: string;
}

export interface ActivityCache {
  id: string;
  athlete_id: string;
  source: ActivitySource;
  title: string | null;
  distance_km: number;
  moving_seconds: number;
  elevation_gain_m: number;
  activity_date: string;
  proof_url: string | null;
  proof_image_url?: string | null;
  external_id: string | null;
  notes: string | null;
  verification_status: VerificationStatus;
  verification_note?: string | null;
  reviewed_at?: string | null;
  created_at: string;
}

export interface MonthlyStats {
  id: string;
  athlete_id: string;
  year: number;
  month: number;
  total_distance_km: number;
  total_moving_seconds: number;
  total_elevation_m: number;
  run_count: number;
  updated_at: string;
}

export interface IndividualLeaderboardRow {
  rank: number;
  athlete_id: string;
  full_name: string;
  avatar_url: string | null;
  city: string | null;
  year: number;
  month?: number;
  total_distance_km: number;
  moving_hours: number;
  total_elevation_m: number;
  run_count: number;
  pending_run_count?: number;
  last_synced_at: string | null;
  last_activity_date: string | null;
}

export interface ClubLeaderboardRow {
  rank: number;
  club_id: string;
  club_name: string;
  slug: string;
  city: string | null;
  country: string | null;
  year: number;
  month?: number;
  member_count: number;
  total_distance_km: number;
  avg_distance_per_member: number;
  total_moving_hours: number;
  total_runs: number;
  pending_runs?: number;
}

export interface ParsedActivity {
  fileName: string;
  source: 'gpx' | 'fit';
  title: string;
  distance_km: number;
  moving_seconds: number;
  elevation_gain_m: number;
  activity_date: string;
  external_id: string;
}
