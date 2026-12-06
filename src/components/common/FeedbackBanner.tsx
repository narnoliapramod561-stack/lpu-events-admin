import React, { useEffect, useRef } from 'react';
import { X } from 'lucide-react';

export const DEFAULT_FEEDBACK_TIMEOUT_MS = 30000;

/**
 * Automatically clears a truthy feedback/status value after `delayMs` milliseconds.
 */
export function useAutoDismiss(
  value: unknown,
  onClear: () => void,
  delayMs: number = DEFAULT_FEEDBACK_TIMEOUT_MS
): void {
  const onClearRef = useRef(onClear);
  onClearRef.current = onClear;

  useEffect(() => {
    if (!value) return;
    const timer = window.setTimeout(() => {
      onClearRef.current();
    }, delayMs);
    return () => window.clearTimeout(timer);
  }, [value, delayMs]);
}

interface FeedbackBannerProps {
  type: 'success' | 'error';
  message: string | null | undefined;
  onClose: () => void;
  autoDismissMs?: number;
  className?: string;
}

/**
 * Dismissible top feedback banner that auto-closes after 30 seconds by default.
 */
export const FeedbackBanner: React.FC<FeedbackBannerProps> = ({
  type,
  message,
  onClose,
  autoDismissMs = DEFAULT_FEEDBACK_TIMEOUT_MS,
  className = 'rounded-xl',
}) => {
  useAutoDismiss(message, onClose, autoDismissMs);

  if (!message) return null;

  const toneClass =
    type === 'success'
      ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
      : 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-800 text-red-800 dark:text-red-200';

  return (
    <div
      role="status"
      className={`px-4 py-3 text-sm border flex items-start justify-between gap-3 ${toneClass} ${className}`}
    >
      <span className="flex-1 leading-relaxed">{message}</span>
      <button
        type="button"
        onClick={onClose}
        aria-label="Close notification"
        title="Dismiss"
        className="shrink-0 -mt-0.5 -mr-1 p-1 rounded-lg opacity-70 hover:opacity-100 hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  );
};
