'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { UserPlus, UserMinus, AlertCircle } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { isSupabaseConfigured } from '@/lib/supabase/config';

interface ClubMembershipButtonProps {
  clubId: string;
  userId: string | null;
  initialIsMember: boolean;
  joinedCount: number;
}

export function ClubMembershipButton({
  clubId,
  userId,
  initialIsMember,
  joinedCount,
}: ClubMembershipButtonProps) {
  const router = useRouter();
  const [isMember, setIsMember] = useState(initialIsMember);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleToggle() {
    setError(null);
    if (!isSupabaseConfigured()) {
      setError('Connect Supabase in .env.local to join or leave clubs.');
      return;
    }
    if (!userId) {
      router.push('/login');
      return;
    }

    const supabase = createClient();
    if (!supabase) return;

    setLoading(true);
    try {
      if (isMember) {
        const { error: leaveError } = await supabase
          .from('club_members')
          .delete()
          .eq('club_id', clubId)
          .eq('athlete_id', userId);
        if (leaveError) throw leaveError;
        setIsMember(false);
      } else {
        if (joinedCount >= 3) {
          throw new Error('Athletes can join a maximum of 3 clubs. Leave one club first.');
        }
        const { error: joinError } = await supabase.from('club_members').insert({
          club_id: clubId,
          athlete_id: userId,
          role: 'member',
        });
        if (joinError) throw joinError;
        setIsMember(true);
      }
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update club membership.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex flex-col items-end gap-2">
      <button
        type="button"
        onClick={handleToggle}
        disabled={loading}
        className={`inline-flex items-center gap-2 px-4 py-2 text-sm cursor-pointer ${
          isMember ? 'btn-secondary' : 'btn-primary'
        }`}
      >
        {isMember ? (
          <>
            <UserMinus className="h-4 w-4" />
            {loading ? 'Leaving...' : 'Leave Club'}
          </>
        ) : (
          <>
            <UserPlus className="h-4 w-4" />
            {loading ? 'Joining...' : 'Join Club'}
          </>
        )}
      </button>

      {error && (
        <p className="flex items-center gap-1 text-xs text-red-700">
          <AlertCircle className="h-3.5 w-3.5 shrink-0" />
          {error}
        </p>
      )}
    </div>
  );
}
