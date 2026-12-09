'use client';

import { useEffect, useState } from 'react';
import { computeRemainingSeconds } from '@/entities/attempt';

const COUNTDOWN_TICK_MS = 250;

export function useCountdown(targetAt: string | null | undefined, clockOffsetMs: number): number {
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    if (!targetAt) {
      return;
    }

    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, COUNTDOWN_TICK_MS);

    return () => {
      window.clearInterval(timer);
    };
  }, [targetAt]);

  if (!targetAt) {
    return 0;
  }

  return computeRemainingSeconds(targetAt, clockOffsetMs, nowMs);
}
