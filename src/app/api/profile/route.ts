import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { isSupabaseConfigured } from '@/lib/supabase/config';
import { DEFAULT_AVATARS } from '@/lib/avatars';

const VALID_DEFAULT_AVATARS = new Set(DEFAULT_AVATARS.map((a) => a.src));

function redirectWith(request: Request, type: 'success' | 'error', text: string) {
  const url = new URL('/profile', request.url);
  url.searchParams.set(type, text);
  return NextResponse.redirect(url, 303);
}

export async function POST(request: Request) {
  if (!isSupabaseConfigured()) {
    return redirectWith(
      request,
      'error',
      'Supabase is not configured. Check your .env.local variables.'
    );
  }

  const supabase = await createClient();
  if (!supabase) {
    return redirectWith(request, 'error', 'Could not initialize Supabase client.');
  }

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return NextResponse.redirect(
      new URL('/login?error=Please+sign+in+to+update+your+profile.', request.url),
      303
    );
  }

  const formData = await request.formData();

  const fullName = String(formData.get('fullName') ?? '').trim();
  const bio = String(formData.get('bio') ?? '').trim();
  const location = String(formData.get('location') ?? '').trim();
  const gender = String(formData.get('gender') ?? '').trim();
  const weightRaw = String(formData.get('weightKg') ?? '').trim();
  const primaryShoe = String(formData.get('primaryShoe') ?? '').trim();
  const primaryShoeKmRaw = String(formData.get('primaryShoeKm') ?? '').trim();
  const pb5k = String(formData.get('pb5k') ?? '').trim();
  const pb10k = String(formData.get('pb10k') ?? '').trim();
  const pbHm = String(formData.get('pbHm') ?? '').trim();
  const pbFm = String(formData.get('pbFm') ?? '').trim();
  const leaderboardDisplayName = String(formData.get('leaderboardDisplayName') ?? '').trim();
  const useNicknameOnLeaderboard = formData.get('useNicknameOnLeaderboard') === 'on';
  const selectedDefaultAvatar = String(formData.get('selectedAvatar') ?? '').trim();
  const avatarEntry = formData.get('avatarFile');

  // Parse numeric fields safely
  const weightKg = weightRaw ? Number(weightRaw) : null;
  if (weightKg !== null && (!Number.isFinite(weightKg) || weightKg < 20 || weightKg > 300)) {
    return redirectWith(request, 'error', 'Weight must be between 20 and 300 kg.');
  }

  const primaryShoeKm = primaryShoeKmRaw ? Number(primaryShoeKmRaw) : 0;
  if (!Number.isFinite(primaryShoeKm) || primaryShoeKm < 0 || primaryShoeKm > 20000) {
    return redirectWith(request, 'error', 'Shoe mileage must be between 0 and 20,000 km.');
  }

  // Handle avatar selection or custom photo upload
  let nextAvatarUrl: string | undefined;

  if (avatarEntry instanceof File && avatarEntry.size > 0) {
    if (avatarEntry.size > 5 * 1024 * 1024) {
      return redirectWith(request, 'error', 'Profile photo must be smaller than 5 MB.');
    }

    const storageClient = createAdminClient() ?? supabase;
    const ext = avatarEntry.name.split('.').pop()?.toLowerCase() || 'jpg';
    const safeExt = /^(png|jpe?g|webp|gif)$/.test(ext) ? ext : 'jpg';
    const storagePath = `${user.id}/avatar-${Date.now()}.${safeExt}`;
    const arrayBuffer = await avatarEntry.arrayBuffer();

    const { error: uploadError } = await storageClient.storage
      .from('avatars')
      .upload(storagePath, Buffer.from(arrayBuffer), {
        contentType: avatarEntry.type || 'image/jpeg',
        upsert: true,
      });

    if (uploadError) {
      return redirectWith(
        request,
        'error',
        `Avatar upload failed: ${uploadError.message}. Make sure you ran supabase/migrations/add_athlete_profile_fields.sql in Supabase SQL Editor.`
      );
    }

    const { data: publicUrlData } = storageClient.storage
      .from('avatars')
      .getPublicUrl(storagePath);
    nextAvatarUrl = publicUrlData.publicUrl;
  } else if (selectedDefaultAvatar && VALID_DEFAULT_AVATARS.has(selectedDefaultAvatar)) {
    nextAvatarUrl = selectedDefaultAvatar;
  }

  const updatePayload: Record<string, unknown> = {
    full_name: fullName || 'Runner',
    bio: bio || null,
    city: location || null,
    location: location || null,
    gender: gender || null,
    weight_kg: weightKg,
    primary_shoe: primaryShoe || null,
    primary_shoe_km: Number(primaryShoeKm.toFixed(1)),
    pb_5k: pb5k || null,
    pb_10k: pb10k || null,
    pb_hm: pbHm || null,
    pb_fm: pbFm || null,
    leaderboard_display_name: leaderboardDisplayName || null,
    use_nickname_on_leaderboard: useNicknameOnLeaderboard,
  };

  if (nextAvatarUrl) {
    updatePayload.avatar_url = nextAvatarUrl;
  }

  const { error: updateError } = await supabase
    .from('athletes')
    .update(updatePayload)
    .eq('id', user.id);

  if (updateError) {
    const missingCol =
      updateError.message.includes('location') ||
      updateError.message.includes('primary_shoe') ||
      updateError.message.includes('pb_') ||
      updateError.message.includes('leaderboard_display_name') ||
      updateError.message.includes('use_nickname_on_leaderboard');

    if (missingCol) {
      // Fallback: save the core columns that always exist and remind the user to run the migration
      const corePayload: Record<string, unknown> = {
        full_name: fullName || 'Runner',
        bio: bio || null,
        city: location || null,
      };
      if (nextAvatarUrl) {
        corePayload.avatar_url = nextAvatarUrl;
      }
      await supabase.from('athletes').update(corePayload).eq('id', user.id);

      return redirectWith(
        request,
        'error',
        'Saved name, bio, city, and avatar, but extra profile columns (PBs, shoes, privacy) are missing. Run supabase/migrations/add_athlete_profile_fields.sql in Supabase SQL Editor.'
      );
    }

    return redirectWith(request, 'error', updateError.message);
  }

  return redirectWith(request, 'success', 'Profile saved successfully!');
}
