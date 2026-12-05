'use client';

import { Clock } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useCallback, useEffect, useRef, useState } from 'react';
import { computeRemainingSeconds, computeServerClockOffset } from '@/entities/attempt';
import { cn } from '@/shared/lib';
import { Badge, Button } from '@/shared/ui';

function formatDuration(totalSeconds: number): string {
  const safe = Math.max(0, Math.trunc(totalSeconds));
  const minutes = Math.floor(safe / 60);
  const seconds = safe % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export type ExamTimerProps = Readonly<{
  serverNow: string;
  deadlineAt: string | null;
  onTimeUp?: (() => void | boolean | Promise<void | boolean>) | undefined;
  className?: string | undefined;
}>;

export function ExamTimer({ serverNow, deadlineAt, onTimeUp, className }: ExamTimerProps) {
  const t = useTranslations('practice');
  const tCommon = useTranslations('common');

  const [initialClock] = useState(() => {
    const offsetMs = computeServerClockOffset(serverNow);
    return {
      serverNow,
      offsetMs,
      remaining: deadlineAt ? computeRemainingSeconds(deadlineAt, offsetMs) : 0,
    };
  });

  const clockRef = useRef({ serverNow: initialClock.serverNow, offsetMs: initialClock.offsetMs });
  const [remainingSeconds, setRemainingSeconds] = useState(initialClock.remaining);
  const [timeUpFailed, setTimeUpFailed] = useState(false);
  const timeUpCalledRef = useRef(false);
  const timeUpFailedRef = useRef(false);
  const onTimeUpRef = useRef(onTimeUp);

  useEffect(() => {
    onTimeUpRef.current = onTimeUp;
  }, [onTimeUp]);

  const triggerTimeUp = useCallback(async () => {
    if (timeUpCalledRef.current) {
      return;
    }
    timeUpCalledRef.current = true;
    timeUpFailedRef.current = false;
    setTimeUpFailed(false);

    try {
      const result = await onTimeUpRef.current?.();
      if (result === false) {
        timeUpCalledRef.current = false;
        timeUpFailedRef.current = true;
        setTimeUpFailed(true);
      }
    } catch {
      timeUpCalledRef.current = false;
      timeUpFailedRef.current = true;
      setTimeUpFailed(true);
    }
  }, []);

  useEffect(() => {
    if (!deadlineAt) {
      return;
    }

    if (clockRef.current.serverNow !== serverNow) {
      clockRef.current = {
        serverNow,
        offsetMs: computeServerClockOffset(serverNow),
      };
    }

    const tick = () => {
      const next = computeRemainingSeconds(deadlineAt, clockRef.current.offsetMs);
      setRemainingSeconds(next);
      if (next === 0 && !timeUpCalledRef.current && !timeUpFailedRef.current) {
        void triggerTimeUp();
      }
    };

    tick();
    const interval = window.setInterval(tick, 1000);
    return () => window.clearInterval(interval);
  }, [deadlineAt, serverNow, triggerTimeUp]);

  if (deadlineAt === null) {
    return null;
  }

  const isWarning = remainingSeconds < 300;
  const formatted = formatDuration(remainingSeconds);

  return (
    <div className={cn('flex items-center gap-2', className)}>
      <Badge
        variant={isWarning ? 'warning' : 'neutral'}
        data-state={isWarning ? 'warning' : 'neutral'}
        aria-label={`${t('timeRemainingLabel')}: ${formatted}`}
        className="tabular-nums"
      >
        <Clock className="size-3.5" aria-hidden="true" />
        <span>{formatted}</span>
      </Badge>

      {timeUpFailed ? (
        <Button type="button" variant="outline" size="sm" onClick={() => void triggerTimeUp()}>
          {tCommon('retry')}
        </Button>
      ) : null}
    </div>
  );
}
