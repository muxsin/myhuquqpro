'use client';

import { Trophy } from 'lucide-react';
import { useTranslations } from 'next-intl';
import {
  DuelStatusBadge,
  formatDuration,
  type DuelResult as DuelResultType,
  type DuelViewResponse,
} from '@/entities/duel';
import { cn, formatShortDate } from '@/shared/lib';
import { Badge, Card, CardContent, CardHeader, CardTitle, type BadgeProps } from '@/shared/ui';

const RESULT_VARIANTS: Readonly<Record<DuelResultType, BadgeProps['variant']>> = {
  win: 'success',
  lose: 'destructive',
  draw: 'neutral',
};

export type DuelResultProps = Readonly<{
  duel: DuelViewResponse;
  className?: string | undefined;
  titleAs?: 'h1' | 'h3' | undefined;
}>;

export function DuelResult({ duel, className, titleAs = 'h3' }: DuelResultProps) {
  const t = useTranslations('duel');

  const sortedSeats = [...duel.seats].sort((a, b) => a.seat - b.seat);
  const mySeat = duel.me ? (sortedSeats.find((seat) => seat.seat === duel.me?.seat) ?? null) : null;
  const myResult = mySeat?.result ?? null;

  const headerTitle =
    myResult === 'win'
      ? t('outcomeWinTitle')
      : myResult === 'lose'
        ? t('outcomeLoseTitle')
        : myResult === 'draw'
          ? t('outcomeDrawTitle')
          : t('outcomeFinishedTitle');

  const finishedDate = duel.finishedAt ? formatShortDate(duel.finishedAt) : '';

  return (
    <Card className={cn('w-full', className)}>
      <CardHeader className="border-b border-border pb-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            {myResult === 'win' ? (
              <Trophy className="size-5 shrink-0 text-accent" aria-hidden="true" />
            ) : null}
            <CardTitle as={titleAs}>{headerTitle}</CardTitle>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {finishedDate ? (
              <span className="text-body2-s text-muted-foreground tabular-nums">
                {finishedDate}
              </span>
            ) : null}
            {myResult ? (
              <Badge variant={RESULT_VARIANTS[myResult]}>{t(`results.${myResult}`)}</Badge>
            ) : (
              <DuelStatusBadge status={duel.status} />
            )}
          </div>
        </div>
      </CardHeader>

      <CardContent className="pt-6">
        <div className="grid gap-3 sm:grid-cols-2">
          {sortedSeats.map((seat) => {
            const isMe = duel.me?.seat === seat.seat;
            const isWinner = seat.result === 'win';
            const seatDisplayName = seat.name.trim() || t('seatLabel', { seat: seat.seat });

            return (
              <div
                key={seat.seat}
                className={cn(
                  'flex flex-col justify-between gap-3 rounded-xl border p-4',
                  isWinner ? 'border-accent bg-accent-soft/30' : 'border-border bg-canvas/50',
                )}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="min-w-0 [overflow-wrap:anywhere] text-body-l text-foreground">
                    {seatDisplayName}
                    {isMe ? ` ${t('youTag')}` : ''}
                  </p>
                  {seat.result ? (
                    <Badge variant={RESULT_VARIANTS[seat.result]} size="sm">
                      {isWinner ? <Trophy className="size-3.5" aria-hidden="true" /> : null}
                      <span>{t(`results.${seat.result}`)}</span>
                    </Badge>
                  ) : null}
                </div>

                {seat.finished ? (
                  <div className="flex items-baseline justify-between gap-4 border-t border-border/70 pt-3">
                    <div>
                      <p className="text-label-s text-muted-foreground">{t('scoreLabel')}</p>
                      <p className="text-h3 text-foreground tabular-nums">
                        {seat.correctCount ?? 0} / {duel.questionCount}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-label-s text-muted-foreground">{t('durationLabel')}</p>
                      <p className="text-subtitle-m text-foreground tabular-nums">
                        {formatDuration(seat.durationMs)}
                      </p>
                    </div>
                  </div>
                ) : (
                  <p className="text-body2-s text-muted-foreground">{t('waitingOpponent')}</p>
                )}
              </div>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}
