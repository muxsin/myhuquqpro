'use client';

import { useTranslations } from 'next-intl';
import type { LiveSeatNumber } from '@/entities/duel';
import { cn } from '@/shared/lib';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/shared/ui';
import { useCountdown } from '../model/use-countdown';
import type { LiveDuelSeatState } from '../model/use-live-duel';

export type CountdownProps = Readonly<{
  startsAt: string | null;
  clockOffsetMs: number;
  seats: readonly LiveDuelSeatState[];
  mySeat: LiveSeatNumber | null;
  className?: string | undefined;
}>;

export function Countdown({ startsAt, clockOffsetMs, seats, mySeat, className }: CountdownProps) {
  const t = useTranslations('duel');
  const remainingSeconds = useCountdown(startsAt, clockOffsetMs);
  const sortedSeats = [...seats].sort((a, b) => a.seat - b.seat);

  return (
    <Card className={cn('w-full text-center', className)}>
      <CardHeader className="space-y-2 pb-2">
        <CardTitle as="h1">{t('countdownTitle')}</CardTitle>
        <CardDescription>{t('countdownSubtitle')}</CardDescription>
      </CardHeader>

      <CardContent className="space-y-6 py-6">
        <div
          role="timer"
          aria-live="polite"
          className="mx-auto flex size-24 items-center justify-center rounded-full border-2 border-primary bg-primary-soft text-h1 text-primary tabular-nums"
        >
          {Math.max(1, remainingSeconds)}
        </div>

        <div className="flex flex-wrap items-center justify-center gap-3 text-body2-m text-foreground">
          {sortedSeats.map((seat, idx) => {
            const displayName = seat.name.trim() || t('seatLabel', { seat: seat.seat });
            const isMe = mySeat === seat.seat;
            return (
              <span key={seat.seat} className="inline-flex items-center gap-3">
                {idx > 0 ? <span className="text-muted-foreground">vs</span> : null}
                <span className="[overflow-wrap:anywhere]">
                  {displayName}
                  {isMe ? ` ${t('youTag')}` : ''}
                </span>
              </span>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}
