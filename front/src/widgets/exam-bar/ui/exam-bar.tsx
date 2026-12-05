'use client';

import { Clock, LayoutGrid } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { AttemptItemView, AttemptView } from '@/entities/attempt';
import { FinishAttemptButton } from '@/features/finish-attempt';
import { cn } from '@/shared/lib';
import {
  Badge,
  Button,
  Card,
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/shared/ui';
import { QuestionMap } from './question-map';

function computeRemainingSeconds(deadlineAt: string, serverOffsetMs: number): number {
  const deadlineMs = new Date(deadlineAt).getTime();
  if (!Number.isFinite(deadlineMs)) {
    return 0;
  }
  const serverNowEstimate = Date.now() + serverOffsetMs;
  return Math.max(0, Math.ceil((deadlineMs - serverNowEstimate) / 1000));
}

function formatDuration(totalSeconds: number): string {
  const safe = Math.max(0, Math.trunc(totalSeconds));
  const minutes = Math.floor(safe / 60);
  const seconds = safe % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export type ExamBarProps = Readonly<{
  attemptId: string;
  items: readonly AttemptItemView[];
  currentPosition: number;
  serverNow: string;
  deadlineAt: string | null;
  onSelectPosition: (position: number) => void;
  onTimeUp?: (() => void | boolean | Promise<void | boolean>) | undefined;
  onFinished?: ((attempt: AttemptView) => void) | undefined;
  className?: string | undefined;
}>;

export function ExamBar({
  attemptId,
  items,
  currentPosition,
  serverNow,
  deadlineAt,
  onSelectPosition,
  onTimeUp,
  onFinished,
  className,
}: ExamBarProps) {
  const t = useTranslations('practice');
  const tCommon = useTranslations('common');

  const [mapOpen, setMapOpen] = useState(false);
  const [serverOffsetMs] = useState(() => {
    const parsedServerNow = new Date(serverNow).getTime();
    return Number.isFinite(parsedServerNow) ? parsedServerNow - Date.now() : 0;
  });
  const [remainingSeconds, setRemainingSeconds] = useState(() =>
    deadlineAt ? computeRemainingSeconds(deadlineAt, serverOffsetMs) : 0,
  );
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

    const tick = () => {
      const next = computeRemainingSeconds(deadlineAt, serverOffsetMs);
      setRemainingSeconds(next);
      if (next === 0 && !timeUpCalledRef.current && !timeUpFailedRef.current) {
        void triggerTimeUp();
      }
    };

    tick();
    const interval = window.setInterval(tick, 1000);
    return () => window.clearInterval(interval);
  }, [deadlineAt, serverOffsetMs, triggerTimeUp]);

  const unansweredCount = items.filter((item) => !item.answer).length;
  const isWarning = deadlineAt !== null && remainingSeconds <= 300;

  return (
    <Card className={cn('sticky top-3 z-30 p-3 md:p-4', className)}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          {deadlineAt !== null ? (
            <Badge
              variant={isWarning ? 'warning' : 'neutral'}
              aria-label={`${t('timeRemainingLabel')}: ${formatDuration(remainingSeconds)}`}
              className="tabular-nums"
            >
              <Clock className="size-3.5" aria-hidden="true" />
              <span>{formatDuration(remainingSeconds)}</span>
            </Badge>
          ) : null}

          {timeUpFailed ? (
            <Button type="button" variant="outline" size="sm" onClick={() => void triggerTimeUp()}>
              {tCommon('retry')}
            </Button>
          ) : null}

          <Sheet open={mapOpen} onOpenChange={setMapOpen}>
            <SheetTrigger asChild>
              <Button type="button" variant="outline" size="sm" className="md:hidden">
                <LayoutGrid className="size-4" aria-hidden="true" />
                <span>{t('questionMapLabel')}</span>
              </Button>
            </SheetTrigger>
            <SheetContent side="bottom" closeLabel={tCommon('close')}>
              <SheetHeader>
                <SheetTitle>{t('questionMapLabel')}</SheetTitle>
              </SheetHeader>
              <QuestionMap
                items={items}
                currentPosition={currentPosition}
                onSelectPosition={(pos) => {
                  onSelectPosition(pos);
                  setMapOpen(false);
                }}
              />
            </SheetContent>
          </Sheet>
        </div>

        <div className="hidden flex-1 justify-center md:flex">
          <QuestionMap
            items={items}
            currentPosition={currentPosition}
            onSelectPosition={onSelectPosition}
          />
        </div>

        <FinishAttemptButton
          attemptId={attemptId}
          unansweredCount={unansweredCount}
          size="sm"
          onFinished={onFinished}
        />
      </div>
    </Card>
  );
}
