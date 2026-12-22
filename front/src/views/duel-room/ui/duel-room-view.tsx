'use client';

import { ArrowLeft, RefreshCw, Swords } from 'lucide-react';
import dynamic from 'next/dynamic';
import { useTranslations } from 'next-intl';
import { useCallback, useState } from 'react';
import { DuelStatusBadge, formatDuration, useDuel } from '@/entities/duel';
import { useSession } from '@/entities/session';
import { JoinDuelButton } from '@/features/join-duel';
import { ShareDuelBox } from '@/features/share-duel';
import { ApiError } from '@/shared/api';
import { DUEL_LIVE_SECONDS_PER_QUESTION, DUEL_SLUG_RE, ROUTES } from '@/shared/config';
import { Link } from '@/shared/i18n';
import { formatShortDate } from '@/shared/lib';
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
  ErrorState,
  Skeleton,
} from '@/shared/ui';
import { DuelResult } from '@/widgets/duel-result';

const DuelLiveRoom = dynamic(() => import('@/widgets/duel-live').then((mod) => mod.DuelLiveRoom), {
  ssr: false,
  loading: () => (
    <section role="status" aria-busy="true" className="mx-auto w-full max-w-3xl space-y-4">
      <Skeleton className="h-9 w-36 rounded-control" />
      <Skeleton className="h-72 w-full rounded-card" />
    </section>
  ),
});

export type DuelRoomViewProps = Readonly<{
  slug: string;
}>;

export function DuelRoomView({ slug }: DuelRoomViewProps) {
  const t = useTranslations('duel');
  const tAuth = useTranslations('auth');
  const tCommon = useTranslations('common');

  const isValidSlug = DUEL_SLUG_RE.test(slug);
  const { user, isLoading: sessionLoading } = useSession();

  const duelQuery = useDuel(slug, {
    enabled: isValidSlug && Boolean(user),
  });
  const [finishedLiveSlug, setFinishedLiveSlug] = useState<string | null>(null);
  const handleLiveFinish = useCallback(() => setFinishedLiveSlug(slug), [slug]);

  if (!isValidSlug) {
    return (
      <section className="mx-auto w-full max-w-3xl">
        <EmptyState
          icon={<Swords className="size-5" aria-hidden="true" />}
          titleAs="h1"
          title={t('notFoundTitle')}
          description={t('notFoundDescription')}
          action={
            <Button asChild>
              <Link href={ROUTES.duel}>{t('createNewDuel')}</Link>
            </Button>
          }
        />
      </section>
    );
  }

  if (sessionLoading || (user && duelQuery.isLoading)) {
    return (
      <section
        role="status"
        aria-busy="true"
        aria-label={tCommon('loading')}
        className="mx-auto w-full max-w-3xl space-y-4"
      >
        <Skeleton className="h-9 w-36 rounded-control" />
        <Skeleton className="h-64 w-full rounded-card" />
      </section>
    );
  }

  if (!user) {
    const returnUrl = ROUTES.duelRoom(slug);
    const loginHref = `${ROUTES.login}?next=${encodeURIComponent(returnUrl)}`;
    const registerHref = `${ROUTES.register}?next=${encodeURIComponent(returnUrl)}`;

    return (
      <section className="mx-auto w-full max-w-3xl space-y-4">
        <Button asChild variant="ghost" size="sm">
          <Link href={ROUTES.duel}>
            <ArrowLeft className="size-4" aria-hidden="true" />
            <span>{t('backToDuels')}</span>
          </Link>
        </Button>

        <Card>
          <CardHeader>
            <CardTitle as="h1">{t('authPromptTitle')}</CardTitle>
            <CardDescription>{t('authPromptDescription')}</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-2 sm:flex-row">
            <Button asChild size="lg" className="w-full sm:w-auto">
              <Link href={loginHref}>{tAuth('signIn')}</Link>
            </Button>
            <Button asChild variant="outline" size="lg" className="w-full sm:w-auto">
              <Link href={registerHref}>{tAuth('register')}</Link>
            </Button>
          </CardContent>
        </Card>
      </section>
    );
  }

  const liveDuel = duelQuery.data?.mode === 'live' && duelQuery.data.me ? duelQuery.data : null;
  const isLiveActive =
    !duelQuery.isError && (liveDuel?.status === 'waiting' || liveDuel?.status === 'in_progress');

  if (liveDuel && (isLiveActive || finishedLiveSlug === slug)) {
    return (
      <DuelLiveRoom
        duel={liveDuel}
        onFinish={handleLiveFinish}
        renderResult={(finishedDuel) => <DuelResult duel={finishedDuel} titleAs="h1" />}
      />
    );
  }

  if (duelQuery.isError) {
    const isNotFound = duelQuery.error instanceof ApiError && duelQuery.error.status === 404;
    if (isNotFound) {
      return (
        <section className="mx-auto w-full max-w-3xl">
          <EmptyState
            icon={<Swords className="size-5" aria-hidden="true" />}
            titleAs="h1"
            title={t('notFoundTitle')}
            description={t('notFoundDescription')}
            action={
              <Button asChild>
                <Link href={ROUTES.duel}>{t('createNewDuel')}</Link>
              </Button>
            }
          />
        </section>
      );
    }

    return (
      <section className="mx-auto w-full max-w-3xl">
        <ErrorState
          titleAs="h1"
          title={t('loadError')}
          retryLabel={tCommon('retry')}
          onRetry={() => void duelQuery.refetch()}
        />
      </section>
    );
  }

  const duel = duelQuery.data;
  if (!duel) {
    return (
      <section className="mx-auto w-full max-w-3xl">
        <EmptyState
          icon={<Swords className="size-5" aria-hidden="true" />}
          titleAs="h1"
          title={t('notFoundTitle')}
          description={t('notFoundDescription')}
          action={
            <Button asChild>
              <Link href={ROUTES.duel}>{t('createNewDuel')}</Link>
            </Button>
          }
        />
      </section>
    );
  }

  const seat1 = duel.seats.find((seat) => seat.seat === 1) ?? null;
  const seat2 = duel.seats.find((seat) => seat.seat === 2) ?? null;
  const mySeat = duel.me ? (duel.seats.find((seat) => seat.seat === duel.me?.seat) ?? null) : null;
  const expiresDate = formatShortDate(duel.expiresAt);

  const backLink = (
    <Button asChild variant="ghost" size="sm">
      <Link href={ROUTES.duel}>
        <ArrowLeft className="size-4" aria-hidden="true" />
        <span>{t('backToDuels')}</span>
      </Link>
    </Button>
  );

  if (duel.status === 'finished') {
    return (
      <section className="mx-auto w-full max-w-3xl space-y-6">
        {backLink}
        <DuelResult duel={duel} titleAs="h1" />
        <div className="flex flex-col gap-2 sm:flex-row">
          {duel.me?.attemptId ? (
            <Button asChild variant="outline" className="w-full sm:w-auto">
              <Link href={ROUTES.result(duel.me.attemptId)}>{t('viewMyResult')}</Link>
            </Button>
          ) : null}
          <Button asChild className="w-full sm:w-auto">
            <Link href={ROUTES.duel}>{t('createNewDuel')}</Link>
          </Button>
        </div>
      </section>
    );
  }

  if (duel.status === 'expired' || duel.status === 'abandoned') {
    const isAbandoned = duel.status === 'abandoned';
    return (
      <section className="mx-auto w-full max-w-3xl space-y-6">
        {backLink}
        <Card>
          <CardHeader className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle as="h1">{isAbandoned ? t('abandonedTitle') : t('expiredTitle')}</CardTitle>
              <DuelStatusBadge status={duel.status} />
            </div>
            <CardDescription>
              {isAbandoned ? t('abandonedDescription') : t('expiredDescription')}
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-2 sm:flex-row">
            <Button asChild className="w-full sm:w-auto">
              <Link href={ROUTES.duel}>{t('createNewDuel')}</Link>
            </Button>
            {duel.me?.attemptId && mySeat?.finished ? (
              <Button asChild variant="outline" className="w-full sm:w-auto">
                <Link href={ROUTES.result(duel.me.attemptId)}>{t('viewMyResult')}</Link>
              </Button>
            ) : null}
          </CardContent>
        </Card>
      </section>
    );
  }

  if (duel.mode === 'live') {
    if (duel.status === 'in_progress' || seat2 !== null) {
      return (
        <section className="mx-auto w-full max-w-3xl space-y-6">
          {backLink}
          <Card>
            <CardHeader className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <CardTitle as="h1">{t('seatTakenTitle')}</CardTitle>
                <DuelStatusBadge status={duel.status} />
              </div>
              <CardDescription>{t('seatTakenDescription')}</CardDescription>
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

    const creatorName = seat1?.name.trim() || t('seatLabel', { seat: 1 });
    return (
      <section className="mx-auto w-full max-w-3xl space-y-6">
        {backLink}
        <Card>
          <CardHeader className="space-y-2 border-b border-border pb-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle as="h1">{t('inviteTitle', { name: creatorName })}</CardTitle>
              <DuelStatusBadge status="waiting" />
            </div>
            <CardDescription>
              {t('inviteLiveDescription', {
                count: duel.questionCount,
                seconds: DUEL_LIVE_SECONDS_PER_QUESTION,
              })}
            </CardDescription>
          </CardHeader>

          <CardContent className="space-y-5 pt-6">
            {expiresDate ? (
              <p className="text-body2-s text-muted-foreground tabular-nums">
                {t('expiresLabel')}: {expiresDate}
              </p>
            ) : null}

            <JoinDuelButton slug={duel.slug} />
          </CardContent>
        </Card>
      </section>
    );
  }

  if (duel.me?.seat === 1) {
    if (!seat1?.finished) {
      return (
        <section className="mx-auto w-full max-w-3xl space-y-6">
          {backLink}
          <Card>
            <CardHeader className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <CardTitle as="h1">{t('creatorPlayingTitle')}</CardTitle>
                <DuelStatusBadge status={duel.status} />
              </div>
              <CardDescription>{t('creatorPlayingDescription')}</CardDescription>
            </CardHeader>
            {duel.me.attemptId ? (
              <CardContent>
                <Button asChild size="lg" className="w-full sm:w-auto">
                  <Link href={ROUTES.testAttempt(duel.me.attemptId)}>{t('continuePlaying')}</Link>
                </Button>
              </CardContent>
            ) : null}
          </Card>
        </section>
      );
    }

    if (duel.status === 'waiting') {
      return (
        <section className="mx-auto w-full max-w-3xl space-y-6">
          {backLink}
          <Card>
            <CardHeader className="space-y-2 border-b border-border pb-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <CardTitle as="h1">{t('title')}</CardTitle>
                <DuelStatusBadge status="waiting" />
              </div>
              <div className="flex flex-wrap items-center gap-4 text-body2-s text-muted-foreground tabular-nums">
                <span>
                  {t('scoreLabel')}: {seat1.correctCount ?? 0} / {duel.questionCount}
                </span>
                <span>
                  {t('durationLabel')}: {formatDuration(seat1.durationMs)}
                </span>
                {expiresDate ? (
                  <span>
                    {t('expiresLabel')}: {expiresDate}
                  </span>
                ) : null}
              </div>
            </CardHeader>
            <CardContent className="space-y-4 pt-6">
              <ShareDuelBox slug={duel.slug} />
              {duel.me.attemptId ? (
                <div className="border-t border-border pt-4">
                  <Button asChild variant="ghost" size="sm">
                    <Link href={ROUTES.result(duel.me.attemptId)}>{t('viewMyResult')}</Link>
                  </Button>
                </div>
              ) : null}
            </CardContent>
          </Card>
        </section>
      );
    }

    const opponentName = seat2?.name.trim() || t('seatLabel', { seat: 2 });
    return (
      <section className="mx-auto w-full max-w-3xl space-y-6">
        {backLink}
        <Card>
          <CardHeader className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle as="h1">{t('opponentPlayingTitle', { name: opponentName })}</CardTitle>
              <DuelStatusBadge status="in_progress" />
            </div>
            <CardDescription>{t('opponentPlayingDescription')}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-wrap items-center gap-4 text-body2-s text-muted-foreground tabular-nums">
              <span>
                {t('scoreLabel')}: {seat1.correctCount ?? 0} / {duel.questionCount}
              </span>
              <span>
                {t('durationLabel')}: {formatDuration(seat1.durationMs)}
              </span>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row">
              <Button
                type="button"
                variant="outline"
                loading={duelQuery.isFetching}
                onClick={() => void duelQuery.refetch()}
              >
                <RefreshCw className="size-4" aria-hidden="true" />
                <span>{t('refreshButton')}</span>
              </Button>
              {duel.me.attemptId ? (
                <Button asChild variant="ghost">
                  <Link href={ROUTES.result(duel.me.attemptId)}>{t('viewMyResult')}</Link>
                </Button>
              ) : null}
            </div>
          </CardContent>
        </Card>
      </section>
    );
  }

  if (duel.me?.seat === 2) {
    const creatorName = seat1?.name.trim() || t('seatLabel', { seat: 1 });
    return (
      <section className="mx-auto w-full max-w-3xl space-y-6">
        {backLink}
        <Card>
          <CardHeader className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle as="h1">{t('inProgressTitle')}</CardTitle>
              <DuelStatusBadge status={duel.status} />
            </div>
            <CardDescription>{t('inProgressDescription')}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {seat1?.finished ? (
              <div className="rounded-xl border border-border bg-canvas/50 p-4">
                <p className="text-body-l text-foreground">{creatorName}</p>
                <div className="mt-2 flex flex-wrap items-center gap-4 text-body2-s text-muted-foreground tabular-nums">
                  <span>
                    {t('scoreLabel')}: {seat1.correctCount ?? 0} / {duel.questionCount}
                  </span>
                  <span>
                    {t('durationLabel')}: {formatDuration(seat1.durationMs)}
                  </span>
                </div>
              </div>
            ) : null}

            {duel.me.attemptId ? (
              <Button asChild size="lg" className="w-full sm:w-auto">
                <Link href={ROUTES.testAttempt(duel.me.attemptId)}>{t('continuePlaying')}</Link>
              </Button>
            ) : null}
          </CardContent>
        </Card>
      </section>
    );
  }

  if (duel.status === 'in_progress' || seat2 !== null) {
    return (
      <section className="mx-auto w-full max-w-3xl space-y-6">
        {backLink}
        <Card>
          <CardHeader className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle as="h1">{t('seatTakenTitle')}</CardTitle>
              <DuelStatusBadge status={duel.status} />
            </div>
            <CardDescription>{t('seatTakenDescription')}</CardDescription>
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

  const creatorName = seat1?.name.trim() || t('seatLabel', { seat: 1 });

  if (!seat1?.finished) {
    return (
      <section className="mx-auto w-full max-w-3xl space-y-6">
        {backLink}
        <Card>
          <CardHeader className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle as="h1">{t('waitingCreatorTitle', { name: creatorName })}</CardTitle>
              <DuelStatusBadge status="waiting" />
            </div>
            <CardDescription>{t('waitingCreatorDescription')}</CardDescription>
          </CardHeader>
          <CardContent>
            <Button
              type="button"
              variant="outline"
              loading={duelQuery.isFetching}
              onClick={() => void duelQuery.refetch()}
            >
              <RefreshCw className="size-4" aria-hidden="true" />
              <span>{t('refreshButton')}</span>
            </Button>
          </CardContent>
        </Card>
      </section>
    );
  }

  return (
    <section className="mx-auto w-full max-w-3xl space-y-6">
      {backLink}
      <Card>
        <CardHeader className="space-y-2 border-b border-border pb-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle as="h1">{t('inviteTitle', { name: creatorName })}</CardTitle>
            <DuelStatusBadge status="waiting" />
          </div>
          <CardDescription>{t('inviteDescription', { count: duel.questionCount })}</CardDescription>
        </CardHeader>

        <CardContent className="space-y-5 pt-6">
          <div className="grid gap-3 rounded-xl border border-border bg-canvas/50 p-4 sm:grid-cols-2">
            <div>
              <p className="text-label-s text-muted-foreground">{t('scoreLabel')}</p>
              <p className="text-h3 text-foreground tabular-nums">
                {seat1.correctCount ?? 0} / {duel.questionCount}
              </p>
            </div>
            <div>
              <p className="text-label-s text-muted-foreground">{t('durationLabel')}</p>
              <p className="text-h3 text-foreground tabular-nums">
                {formatDuration(seat1.durationMs)}
              </p>
            </div>
          </div>

          {expiresDate ? (
            <p className="text-body2-s text-muted-foreground tabular-nums">
              {t('expiresLabel')}: {expiresDate}
            </p>
          ) : null}

          <JoinDuelButton slug={duel.slug} />
        </CardContent>
      </Card>
    </section>
  );
}
