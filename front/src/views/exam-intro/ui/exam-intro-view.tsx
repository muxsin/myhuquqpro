'use client';

import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, Clock, FileText } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { attemptKeys, getActiveAttempt, type ActiveAttemptResponse } from '@/entities/attempt';
import { useSession } from '@/entities/session';
import { isPro, ProLock } from '@/entities/user';
import { ProOffer } from '@/features/redeem-pro-code';
import { useStartAttempt } from '@/features/start-attempt';
import { ROUTES } from '@/shared/config';
import { Link } from '@/shared/i18n';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  ConfirmDialog,
  ErrorState,
  Skeleton,
} from '@/shared/ui';

export function ExamIntroView() {
  const t = useTranslations('testsViews.examIntro');
  const tCommon = useTranslations('common');

  const {
    user,
    isLoading: isSessionLoading,
    isError: isSessionError,
    refetch: refetchSession,
  } = useSession();
  const [proDialogOpen, setProDialogOpen] = useState(false);
  const hasPro = isPro(user);

  const activeQuery = useQuery<ActiveAttemptResponse>({
    queryKey: attemptKeys.active(),
    queryFn: ({ signal }) => getActiveAttempt({ signal }),
    enabled: hasPro,
    retry: false,
  });

  const {
    start,
    startAsync,
    isPending: isStarting,
  } = useStartAttempt({
    kind: 'exam',
    includeTimer: false,
  });

  const activeExam =
    activeQuery.data?.attempt &&
    activeQuery.data.attempt.status === 'active' &&
    activeQuery.data.attempt.kind === 'exam'
      ? activeQuery.data.attempt
      : null;

  const formatParts = [
    { label: t('parts.y1Label'), value: t('parts.y1Value') },
    { label: t('parts.y2Label'), value: t('parts.y2Value') },
    { label: t('parts.openLabel'), value: t('parts.openValue') },
  ];

  const gradeScale = [
    t('grades.aPlus'),
    t('grades.a'),
    t('grades.bPlus'),
    t('grades.b'),
    t('grades.cPlus'),
    t('grades.c'),
    t('grades.notReady'),
  ];

  const renderActionBlock = () => {
    if (isSessionLoading) {
      return (
        <div role="status" aria-busy="true" aria-label={tCommon('loading')}>
          <Skeleton className="h-36 w-full rounded-card" />
        </div>
      );
    }

    if (isSessionError) {
      return (
        <ErrorState
          title={t('loadError')}
          retryLabel={tCommon('retry')}
          onRetry={() => void refetchSession()}
        />
      );
    }

    if (!user) {
      return (
        <Card>
          <CardHeader className="space-y-1">
            <CardTitle>{t('guestTitle')}</CardTitle>
            <CardDescription>{t('guestDescription')}</CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild className="w-full sm:w-auto">
              <Link href={ROUTES.login}>{t('guestAction')}</Link>
            </Button>
          </CardContent>
        </Card>
      );
    }

    if (!hasPro) {
      return (
        <ProLock
          reason={t('proLockReason')}
          open={proDialogOpen}
          onOpenChange={setProDialogOpen}
          offerContent={
            <ProOffer
              onRedeemed={() => {
                setProDialogOpen(false);
              }}
            />
          }
        />
      );
    }

    if (activeQuery.isLoading) {
      return (
        <div role="status" aria-busy="true" aria-label={tCommon('loading')}>
          <Skeleton className="h-36 w-full rounded-card" />
        </div>
      );
    }

    if (activeQuery.isError) {
      return (
        <ErrorState
          title={t('loadError')}
          retryLabel={tCommon('retry')}
          onRetry={() => void activeQuery.refetch()}
        />
      );
    }

    if (activeExam) {
      return (
        <Card className="border-primary/30 bg-primary-soft">
          <CardHeader className="space-y-1">
            <CardTitle>{t('activeTitle')}</CardTitle>
            <CardDescription className="text-primary-soft-foreground">
              {t('activeDescription')}
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-3 sm:flex-row">
            <Button asChild className="w-full sm:w-auto">
              <Link href={ROUTES.testAttempt(activeExam.id)}>{t('resumeButton')}</Link>
            </Button>

            <ConfirmDialog
              variant="destructive"
              title={t('restartConfirmTitle')}
              description={t('restartConfirmDescription')}
              confirmLabel={t('restartConfirmAction')}
              cancelLabel={t('restartCancelAction')}
              loading={isStarting}
              onConfirm={async () => {
                await startAsync();
              }}
              trigger={
                <Button type="button" variant="outline" className="w-full sm:w-auto">
                  {t('restartButton')}
                </Button>
              }
            />
          </CardContent>
        </Card>
      );
    }

    return (
      <Card>
        <CardContent className="pt-6">
          <Button type="button" loading={isStarting} onClick={start} className="w-full sm:w-auto">
            {t('startButton')}
          </Button>
        </CardContent>
      </Card>
    );
  };

  return (
    <div className="mx-auto w-full max-w-3xl space-y-6">
      <Button asChild variant="ghost" size="sm">
        <Link href={ROUTES.tests}>
          <ArrowLeft className="size-4" aria-hidden="true" />
          <span>{t('backToTopics')}</span>
        </Link>
      </Button>

      <div className="space-y-1.5">
        <h1 className="text-h2 text-foreground">{t('title')}</h1>
        <p className="text-body-s text-muted-foreground">{t('subtitle')}</p>
      </div>

      {renderActionBlock()}

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader className="space-y-3">
            <CardTitle>{t('formatTitle')}</CardTitle>
            <div className="flex flex-wrap gap-2">
              <Badge variant="info" className="tabular-nums">
                <FileText className="size-3.5" aria-hidden="true" />
                <span>{t('totalQuestionsValue')}</span>
              </Badge>
              <Badge variant="neutral" className="tabular-nums">
                <Clock className="size-3.5" aria-hidden="true" />
                <span>{t('durationValue')}</span>
              </Badge>
            </div>
          </CardHeader>
          <CardContent>
            <dl className="divide-y divide-border text-body2-s">
              {formatParts.map((part) => (
                <div key={part.label} className="flex items-center justify-between gap-2 py-2.5">
                  <dt className="text-muted-foreground">{part.label}</dt>
                  <dd className="font-medium text-foreground tabular-nums">{part.value}</dd>
                </div>
              ))}
            </dl>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{t('gradesTitle')}</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="divide-y divide-border text-body2-s text-foreground tabular-nums">
              {gradeScale.map((row) => (
                <li key={row} className="py-2">
                  {row}
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
