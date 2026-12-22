'use client';

import { CheckCircle2, Clock, WifiOff } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { DuelStatusBadge, formatDuration, type LiveSeatNumber } from '@/entities/duel';
import { ShareDuelBox } from '@/features/share-duel';
import { DUEL_LIVE_SECONDS_PER_QUESTION } from '@/shared/config';
import { cn } from '@/shared/lib';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  ConfirmDialog,
} from '@/shared/ui';
import { useCountdown } from '../model/use-countdown';
import type { LiveDuelSeatState } from '../model/use-live-duel';

export type LobbyProps = Readonly<{
  slug: string;
  mySeat: LiveSeatNumber | null;
  seats: readonly LiveDuelSeatState[];
  expiresAt: string | null;
  clockOffsetMs: number;
  questionCount: number;
  readyPending: boolean;
  leavePending: boolean;
  onReady: () => void;
  onLeave: () => void;
  className?: string | undefined;
}>;

export function Lobby({
  slug,
  mySeat,
  seats,
  expiresAt,
  clockOffsetMs,
  questionCount,
  readyPending,
  leavePending,
  onReady,
  onLeave,
  className,
}: LobbyProps) {
  const t = useTranslations('duel');
  const remainingSeconds = useCountdown(expiresAt, clockOffsetMs);

  const sortedSeats = [...seats].sort((a, b) => a.seat - b.seat);
  const seat1 = sortedSeats.find((seat) => seat.seat === 1) ?? null;
  const seat2 = sortedSeats.find((seat) => seat.seat === 2) ?? null;
  const mySeatState = mySeat ? (sortedSeats.find((seat) => seat.seat === mySeat) ?? null) : null;
  const myReady = Boolean(mySeatState?.ready);
  const bothSeated = Boolean(seat1 && seat2);

  return (
    <Card className={cn('w-full', className)}>
      <CardHeader className="space-y-2 border-b border-border pb-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle as="h1">{t('liveLobbyTitle')}</CardTitle>
          <DuelStatusBadge status="waiting" />
        </div>
        <CardDescription>
          {bothSeated ? t('waitingOpponentReady') : t('waitingBothJoin')}
        </CardDescription>
        <div className="flex flex-wrap items-center gap-4 text-body2-s text-muted-foreground tabular-nums">
          <span>
            {questionCount} · {t('liveMetaRound', { seconds: DUEL_LIVE_SECONDS_PER_QUESTION })}
          </span>
          {expiresAt ? (
            <span className="inline-flex items-center gap-1.5">
              <Clock className="size-3.5" aria-hidden="true" />
              <span>{formatDuration(remainingSeconds * 1_000)}</span>
            </span>
          ) : null}
        </div>
      </CardHeader>

      <CardContent className="space-y-5 pt-6">
        <div className="grid gap-3 sm:grid-cols-2">
          {([1, 2] as const).map((seatNumber) => {
            const seat = seatNumber === 1 ? seat1 : seat2;
            const isMe = mySeat === seatNumber;

            if (!seat) {
              return (
                <div
                  key={seatNumber}
                  className="flex min-h-24 flex-col justify-center gap-1.5 rounded-xl border border-dashed border-border bg-canvas/50 p-4"
                >
                  <p className="text-label-m text-muted-foreground">
                    {t('seatLabel', { seat: seatNumber })}
                  </p>
                  <p className="text-body2-s text-muted-foreground">{t('waitingOpponent')}</p>
                </div>
              );
            }

            const displayName = seat.name.trim() || t('seatLabel', { seat: seat.seat });

            return (
              <div
                key={seat.seat}
                className={cn(
                  'flex min-h-24 flex-col justify-between gap-3 rounded-xl border p-4',
                  seat.ready ? 'border-accent bg-accent-soft/25' : 'border-border bg-canvas/50',
                )}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <p className="min-w-0 [overflow-wrap:anywhere] text-body-l text-foreground">
                    {displayName}
                    {isMe ? ` ${t('youTag')}` : ''}
                  </p>
                  {!seat.connected ? (
                    <Badge variant="warning" size="sm">
                      <WifiOff className="size-3" aria-hidden="true" />
                      <span>{t('offlineBadge')}</span>
                    </Badge>
                  ) : null}
                </div>

                <div>
                  <Badge variant={seat.ready ? 'success' : 'neutral'} size="sm">
                    {seat.ready ? <CheckCircle2 className="size-3.5" aria-hidden="true" /> : null}
                    <span>{seat.ready ? t('readyBadge') : t('notReadyBadge')}</span>
                  </Badge>
                </div>
              </div>
            );
          })}
        </div>

        {!bothSeated ? <ShareDuelBox slug={slug} /> : null}

        <div className="flex flex-col gap-2 border-t border-border pt-4 sm:flex-row sm:items-center sm:justify-between">
          {myReady ? (
            <p className="text-body2-m text-muted-foreground">{t('waitingOpponentReady')}</p>
          ) : (
            <Button
              type="button"
              variant={bothSeated ? 'default' : 'secondary'}
              size="lg"
              loading={readyPending}
              disabled={!mySeatState || readyPending}
              onClick={onReady}
              className="w-full sm:w-auto"
            >
              {t('readyButton')}
            </Button>
          )}

          <ConfirmDialog
            title={t('leaveConfirmTitle')}
            description={
              bothSeated ? t('leaveConfirmDescription') : t('leaveLobbyConfirmDescription')
            }
            confirmLabel={t('leaveButton')}
            cancelLabel={t('cancelButton')}
            variant="destructive"
            loading={leavePending}
            onConfirm={onLeave}
            trigger={
              <Button
                type="button"
                variant="outline"
                loading={leavePending}
                className="w-full sm:w-auto"
              >
                {t('leaveButton')}
              </Button>
            }
          />
        </div>
      </CardContent>
    </Card>
  );
}
