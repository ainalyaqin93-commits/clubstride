import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { isSupabaseConfigured } from '@/lib/supabase/config';
import { slugify } from '@/lib/format';

function redirectWithFeedback(request: Request, type: 'success' | 'error', text: string) {
  const url = new URL('/clubs', request.url);
  url.searchParams.set(type, text);
  return NextResponse.redirect(url, 303);
}

export async function POST(request: Request) {
  const formData = await request.formData();
  const name = String(formData.get('name') ?? '').trim();
  const city = String(formData.get('city') ?? '').trim();
  const country = String(formData.get('country') ?? '').trim();
  const description = String(formData.get('description') ?? '').trim();

  if (!isSupabaseConfigured()) {
    return redirectWithFeedback(
      request,
      'error',
      'Connect Supabase in .env.local to submit a club request.'
    );
  }

  const supabase = await createClient();
  if (!supabase) {
    return redirectWithFeedback(request, 'error', 'Supabase client could not be initialized.');
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.redirect(
      new URL('/login?error=Please+sign+in+before+requesting+a+new+club.', request.url),
      303
    );
  }

  if (name.length < 3) {
    return redirectWithFeedback(
      request,
      'error',
      'Club name must be at least 3 characters long.'
    );
  }

  const { error } = await supabase.from('clubs').insert({
    name,
    slug: `${slugify(name)}-${Date.now().toString(36).slice(-4)}`,
    city: city || null,
    country: country || null,
    description: description || null,
    status: 'pending',
    created_by: user.id,
  });

  if (error) {
    return redirectWithFeedback(request, 'error', error.message);
  }

  return redirectWithFeedback(
    request,
    'success',
    `Submitted request for "${name}" (status: pending). It will appear publicly once approved.`
  );
}
