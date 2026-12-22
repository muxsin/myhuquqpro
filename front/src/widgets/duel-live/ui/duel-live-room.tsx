'use client';

import { ArrowLeft } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect, type ReactNode } from 'react';
import {
  DuelStatusBadge,
  formatDuration,
  type DuelFinishedEvent,
  type DuelViewResponse,
} from '@/entities/duel';
import { ROUTES } from '@/shared/config';
import { Link } from '@/shared/i18n';
import { cn } from '@/shared/lib';
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  ErrorState,
  FormError,
  Skeleton,
} from '@/shared/ui';
import { liveErrorKey } from '../model/live-error-key';
import { useLiveDuel } from '../model/use-live-duel';
import { Countdown } from './countdown';
import { DuelScoreboard } from './duel-scoreboard';
import { LiveQuestion } from './live-question';
import { Lobby } from './lobby';
import { ReconnectBanner } from './reconnect-banner';

export type DuelLiveRoomProps = Readonly<{
  duel: DuelViewResponse;
  renderResult?: ((duel: DuelViewResponse) => ReactNode) | undefined;
  onFinish?: (() => void) | undefined;
  className?: string | undefined;
}>;

function toFinishedDuelView(
  baseDuel: DuelViewResponse,
  finished: DuelFinishedEvent,
  mySeat: 1 | 2 | null,
): DuelViewResponse {
  return {
    slug: finished.slug,
    mode: 'live',
    status: finished.status,
    questionCount: baseDuel.questionCount,
    expiresAt: baseDuel.expiresAt,
    finishedAt: finished.finishedAt,
    seats: finished.seats.map((seat) => ({
      seat: seat.seat,
      name: seat.name,
      finished: true,
      correctCount: seat.correctCount,
      durationMs: seat.durationMs,
      result: seat.result,
    })),
    me: mySeat ? { seat: mySeat, attemptId: finished.myAttemptId } : baseDuel.me,
  };
}

export function DuelLiveRoom({ duel, renderResult, onFinish, className }: DuelLiveRoomProps) {
  const t = useTranslations('duel');
  const tCommon = useTranslations('common');

  const live = useLiveDuel(duel.slug, duel.questionCount);
  const isFinished = live.phase === 'finished' && live.finished !== null;

  useEffect(() => {
    if (isFinished) {
      onFinish?.();
    }
  }, [isFinished, onFinish]);

  const opponent =
    live.mySeat !== null ? (live.seats.find((seat) => seat.seat !== live.mySeat) ?? null) : null;

  const backLink = (
    <Button asChild variant="ghost" size="sm">
      <Link href={ROUTES.duel}>
        <ArrowLeft className="size-4" aria-hidden="true" />
        <span>{t('backToDuels')}</span>
      </Link>
    </Button>
  );

  if (live.phase === 'finished' && live.finished) {
    const finishedDuel = toFinishedDuelView(duel, live.finished, live.mySeat);
    const forfeitNote =
      live.finished.reason === 'forfeit' && live.mySeat !== null
        ? live.finished.forfeitSeat === live.mySeat
          ? t('forfeitLoseNote')
          : t('forfeitWinNote')
        : null;

    return (
      <section className={cn('mx-auto w-full max-w-3xl space-y-6', className)}>
        {backLink}

        {forfeitNote ? (
          <div
            role="status"
            className="rounded-control border border-border bg-secondary px-4 py-3 text-body2-m text-foreground"
          >
            {forfeitNote}
          </div>
        ) : null}

        {renderResult ? (
          renderResult(finishedDuel)
        ) : (
          <Card>
            <CardHeader className="space-y-2 border-b border-border pb-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <CardTitle as="h1">{t('outcomeFinishedTitle')}</CardTitle>
                <DuelStatusBadge status={finishedDuel.status} />
              </div>
            </CardHeader>
            <CardContent className="grid gap-3 pt-6 sm:grid-cols-2">
              {finishedDuel.seats.map((seat) => (
                <div
                  key={seat.seat}
                  className="rounded-xl border border-border bg-canvas/50 p-4 tabular-nums"
                >
                  <p className="text-body-l text-foreground">
                    {seat.name.trim() || t('seatLabel', { seat: seat.seat })}
                    {live.mySeat === seat.seat ? ` ${t('youTag')}` : ''}
                  </p>
                  <p className="mt-2 text-h3 text-foreground">
                    {seat.correctCount ?? 0} / {finishedDuel.questionCount}
                  </p>
                  <p className="text-body2-s text-muted-foreground">
                    {formatDuration(seat.durationMs)}
                  </p>
                </div>
              ))}
            </CardContent>
          </Card>
        )}

        <div className="flex flex-col gap-2 sm:flex-row">
          {live.finished.myAttemptId ? (
            <Button asChild variant="outline" className="w-full sm:w-auto">
              <Link href={ROUTES.result(live.finished.myAttemptId)}>{t('viewMyResult')}</Link>
            </Button>
          ) : null}
          <Button asChild className="w-full sm:w-auto">
            <Link href={ROUTES.duel}>{t('createNewDuel')}</Link>
          </Button>
        </div>
      </section>
    );
  }

  if (live.phase === 'expired' || live.phase === 'abandoned') {
    const isAbandoned = live.phase === 'abandoned';
    return (
      <section className={cn('mx-auto w-full max-w-3xl space-y-6', className)}>
        {backLink}
        <Card>
          <CardHeader className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle as="h1">{isAbandoned ? t('abandonedTitle') : t('expiredTitle')}</CardTitle>
              <DuelStatusBadge status={live.phase} />
            </div>
            <CardDescription>
              {isAbandoned ? t('abandonedDescription') : t('expiredDescription')}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild className="w-full sm:w-auto">
              <Link href={ROUTES.duel}>{t('createNewDuel')}</Link>
            </Button>
          </CardContent>
        </Card>
      </section>
    );
  }

  if (live.phase === null) {
    if (live.connectionState === 'auth_error') {
      return (
        <section className={cn('mx-auto w-full max-w-3xl space-y-4', className)}>
          <h1 className="sr-only">{t('title')}</h1>
          {backLink}
          <ReconnectBanner
            slug={duel.slug}
            connectionState={live.connectionState}
            opponent={null}
            clockOffsetMs={live.clockOffsetMs}
          />
        </section>
      );
    }

    if (live.errorCode !== null) {
      return (
        <section className={cn('mx-auto w-full max-w-3xl space-y-4', className)}>
          {backLink}
          <ErrorState
            titleAs="h1"
            title={t(liveErrorKey(live.errorCode))}
            retryLabel={tCommon('retry')}
            onRetry={live.reconnect}
          />
        </section>
      );
    }

    return (
      <section
        role="status"
        aria-busy="true"
        aria-label={tCommon('loading')}
        className={cn('mx-auto w-full max-w-3xl space-y-4', className)}
      >
        <Skeleton className="h-9 w-36 rounded-control" />
        <Skeleton className="h-72 w-full rounded-card" />
      </section>
    );
  }

  return (
    <section className={cn('mx-auto w-full max-w-3xl space-y-4', className)}>
      {live.phase === 'lobby' || live.phase === 'countdown' ? null : (
        <h1 className="sr-only">{t('title')}</h1>
      )}
      {live.phase === 'lobby' ? backLink : null}

      <ReconnectBanner
        slug={duel.slug}
        connectionState={live.connectionState}
        opponent={opponent}
        clockOffsetMs={live.clockOffsetMs}
        onRetry={live.reconnect}
      />

      <FormError message={live.errorCode === null ? null : t(liveErrorKey(live.errorCode))} />

      {live.phase === 'lobby' ? (
        <Lobby
          slug={duel.slug}
          mySeat={live.mySeat}
          seats={live.seats}
          expiresAt={live.expiresAt}
          clockOffsetMs={live.clockOffsetMs}
          questionCount={live.total}
          readyPending={live.readyPending}
          leavePending={live.leavePending}
          onReady={live.markReady}
          onLeave={live.leaveDuel}
        />
      ) : null}

      {live.phase === 'countdown' ? (
        <Countdown
          startsAt={live.startsAt}
          clockOffsetMs={live.clockOffsetMs}
          seats={live.seats}
          mySeat={live.mySeat}
        />
      ) : null}

      {(live.phase === 'question' || live.phase === 'between_rounds') && live.question ? (
        <div className="space-y-4">
          <DuelScoreboard
            seats={live.seats}
            mySeat={live.mySeat}
            questionIndex={live.question.index}
            total={live.question.total}
          />
          <LiveQuestion
            question={live.question}
            myChoice={live.myChoice}
            roundClosed={live.roundClosed}
            answerPending={live.answerPending}
            clockOffsetMs={live.clockOffsetMs}
            leavePending={live.leavePending}
            onAnswer={live.submitAnswer}
            onLeave={live.leaveDuel}
          />
        </div>
      ) : null}
    </section>
  );
}
