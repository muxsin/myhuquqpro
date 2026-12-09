'use client';

import { Check, Clock, WifiOff } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { LiveSeatNumber } from '@/entities/duel';
import { cn } from '@/shared/lib';
import { Badge, Card, CardContent, Progress } from '@/shared/ui';
import type { LiveDuelSeatState } from '../model/use-live-duel';

export type DuelScoreboardProps = Readonly<{
  seats: readonly LiveDuelSeatState[];
  mySeat: LiveSeatNumber | null;
  questionIndex: number;
  total: number;
  className?: string | undefined;
}>;

export function DuelScoreboard({
  seats,
  mySeat,
  questionIndex,
  total,
  className,
}: DuelScoreboardProps) {
  const t = useTranslations('duel');
  const sortedSeats = [...seats].sort((a, b) => a.seat - b.seat);
  const progressValue = total > 0 ? Math.min(100, ((questionIndex + 1) / total) * 100) : 0;

  return (
    <Card className={cn('w-full', className)}>
      <CardContent className="space-y-4 pt-5">
        <div className="grid gap-3 sm:grid-cols-2">
          {sortedSeats.map((seat) => {
            const isMe = mySeat === seat.seat;
            const displayName = seat.name.trim() || t('seatLabel', { seat: seat.seat });

            return (
              <div
                key={seat.seat}
                className={cn(
                  'flex min-w-0 items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5',
                  isMe ? 'border-primary/40 bg-primary-soft/35' : 'border-border bg-canvas/50',
                )}
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                    <p className="flex min-w-0 max-w-full items-center gap-1 text-body2-m text-foreground">
                      <span className="min-w-0 truncate">{displayName}</span>
                      {isMe ? <span className="shrink-0">{t('youTag')}</span> : null}
                    </p>
                    {!seat.connected ? (
                      <Badge variant="warning" size="sm">
                        <WifiOff className="size-3" aria-hidden="true" />
                        <span>{t('offlineBadge')}</span>
                      </Badge>
                    ) : null}
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant={seat.answeredThisRound ? 'success' : 'neutral'} size="sm">
                      {seat.answeredThisRound ? (
                        <Check className="size-3" aria-hidden="true" />
                      ) : (
                        <Clock className="size-3" aria-hidden="true" />
                      )}
                      <span>
                        {seat.answeredThisRound ? t('answeredThisRound') : t('thinkingThisRound')}
                      </span>
                    </Badge>
                  </div>
                </div>

                <div className="shrink-0 text-right tabular-nums">
                  <p className="text-subtitle-m text-foreground">
                    {seat.score} / {total}
                  </p>
                  <p className="text-caption text-muted-foreground">
                    {seat.answeredCount} / {total}
                  </p>
                </div>
              </div>
            );
          })}
        </div>

        <Progress value={progressValue} aria-label={`${questionIndex + 1} / ${total}`} />
      </CardContent>
    </Card>
  );
}
