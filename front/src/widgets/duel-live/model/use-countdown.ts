'use client';

import { useEffect, useState } from 'react';
import { computeRemainingSeconds } from '@/entities/attempt';

const COUNTDOWN_TICK_MS = 250;

export function useCountdown(targetAt: string | null | undefined, clockOffsetMs: number): number {
  const [remainingSeconds, setRemainingSeconds] = useState<number>(() =>
    targetAt ? computeRemainingSeconds(targetAt, clockOffsetMs) : 0,
  );

  useEffect(() => {
    if (!targetAt) {
      return;
    }

    const sync = () => {
      setRemainingSeconds(computeRemainingSeconds(targetAt, clockOffsetMs));
    };

    sync();
    const timer = window.setInterval(sync, COUNTDOWN_TICK_MS);

    return () => {
      window.clearInterval(timer);
    };
  }, [targetAt, clockOffsetMs]);

  return targetAt ? remainingSeconds : 0;
}
