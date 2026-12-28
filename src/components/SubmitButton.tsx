'use client';

import { useState } from 'react';
import { Loader2 } from 'lucide-react';

interface SubmitButtonProps {
  children: React.ReactNode;
  pendingText?: string;
  className?: string;
  disabled?: boolean;
  formAction?: string;
  formMethod?: string;
  title?: string;
}

export function SubmitButton({
  children,
  pendingText = 'Saving...',
  className = '',
  disabled = false,
  formAction,
  formMethod,
  title,
}: SubmitButtonProps) {
  const [submitting, setSubmitting] = useState(false);

  return (
    <button
      type="submit"
      formAction={formAction}
      formMethod={formMethod}
      title={title}
      disabled={disabled || submitting}
      onClick={(e) => {
        if (disabled || submitting) {
          e.preventDefault();
          return;
        }
        // Only disable after the current click task so native HTML form POST submits reliably.
        setTimeout(() => setSubmitting(true), 0);
      }}
      className={className}
    >
      {submitting ? (
        <>
          <Loader2 className="h-4 w-4 animate-spin shrink-0" />
          <span>{pendingText}</span>
        </>
      ) : (
        children
      )}
    </button>
  );
}
