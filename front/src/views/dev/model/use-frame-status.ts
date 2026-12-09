'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { DEV_FRAME_TIMEOUT_MS } from '@/shared/config/site';

export type FrameStatus = 'loading' | 'loaded' | 'fallback';

export function useFrameStatus(timeoutMs = DEV_FRAME_TIMEOUT_MS) {
  const [status, setStatus] = useState<FrameStatus>('loading');
  const timerRef = useRef<number | null>(null);

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  useEffect(() => {
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      setStatus((prev) => (prev === 'loading' ? 'fallback' : prev));
    }, timeoutMs);

    return clearTimer;
  }, [timeoutMs, clearTimer]);

  const handleLoad = useCallback(() => {
    clearTimer();
    setStatus('loaded');
  }, [clearTimer]);

  const handleError = useCallback(() => {
    clearTimer();
    setStatus('fallback');
  }, [clearTimer]);

  return {
    status,
    handleLoad,
    handleError,
  };
}
