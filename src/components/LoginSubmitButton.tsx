'use client';

import { useState } from 'react';
import { ArrowRight, Loader2 } from 'lucide-react';

interface LoginSubmitButtonProps {
  mode: 'signin' | 'signup';
}

export function LoginSubmitButton({ mode }: LoginSubmitButtonProps) {
  const [submitting, setSubmitting] = useState(false);

  return (
    <button
      type="submit"
      onClick={() => {
        // Show immediate visual feedback while allowing the native HTML form POST to proceed.
        setTimeout(() => setSubmitting(true), 0);
      }}
      className="btn-primary flex w-full items-center justify-center gap-2 py-2.5 text-sm cursor-pointer min-h-[44px] touch-manipulation"
    >
      {submitting ? (
        <>
          <Loader2 className="h-4 w-4 animate-spin" />
          <span>{mode === 'signin' ? 'Signing in...' : 'Creating account...'}</span>
        </>
      ) : (
        <>
          <span>{mode === 'signin' ? 'Sign in' : 'Create account'}</span>
          <ArrowRight className="h-4 w-4" />
        </>
      )}
    </button>
  );
}
