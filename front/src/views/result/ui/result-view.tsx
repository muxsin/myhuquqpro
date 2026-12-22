'use client';

import { ArrowLeft, Award } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { attemptKeys, getAttempt, type AttemptView } from '@/entities/attempt';
import { useMyCertificates } from '@/entities/certificate';
import { DuelStatusBadge, useDuel } from '@/entities/duel';
import { DownloadCertificateButtons } from '@/features/download-certificate';
import { ShareDuelBox } from '@/features/share-duel';
import { COURSE_S3_PASS_PERCENT, ROUTES } from '@/shared/config';
import { Link, useRouter } from '@/shared/i18n';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  ErrorState,
  Skeleton,
} from '@/shared/ui';
import { AttemptReview } from '@/widgets/attempt-review';
import { DuelResult } from '@/widgets/duel-result';
import { ResultSummary } from '@/widgets/result-summary';

export type ResultViewProps = Readonly<{
  attemptId: string;
}>;

export function ResultView({ attemptId }: ResultViewProps) {
  const router = useRouter();
  const t = useTranslations('testsViews.result');
  const tDuel = useTranslations('duel');
  const tCommon = useTranslations('common');

  const {
    data: attempt,
    isLoading,
    isError,
    refetch,
  } = useQuery<AttemptView>({
    queryKey: attemptKeys.detail(attemptId),
    queryFn: ({ signal }) => getAttempt(attemptId, { signal }),
    retry: false,
  });

  const isDuelAttempt = attempt?.kind === 'duel';
  const duelSlug = isDuelAttempt ? (attempt.duel?.slug ?? '') : '';
  const duelQuery = useDuel(duelSlug, {
    enabled: Boolean(duelSlug),
  });

  const isCourseStage = attempt?.kind === 'course_s2' || attempt?.kind === 'course_s3';
  const certificateCode =
    attempt?.kind === 'course_s3' &&
    (attempt.percent ?? 0) >= COURSE_S3_PASS_PERCENT &&
    attempt.certificateCode
      ? attempt.certificateCode
      : null;

  const { items: myCertificates } = useMyCertificates({
    enabled: Boolean(certificateCode),
  });
  const matchingCertificate = certificateCode
    ? (myCertificates.find((item) => item.publicCode === certificateCode) ?? null)
    : null;

  useEffect(() => {
    if (attempt && attempt.status === 'active') {
      router.replace(ROUTES.testAttempt(attempt.id));
    }
  }, [attempt, router]);

  if (isLoading) {
    return (
      <div
        role="status"
        aria-busy="true"
        aria-label={tCommon('loading')}
        className="mx-auto w-full max-w-3xl space-y-6"
      >
        <Skeleton className="h-56 w-full rounded-card" />
        <Skeleton className="h-48 w-full rounded-card" />
      </div>
    );
  }

  if (isError || !attempt) {
    return (
      <div className="mx-auto w-full max-w-3xl">
        <ErrorState
          titleAs="h1"
          title={t('loadError')}
          retryLabel={tCommon('retry')}
          onRetry={() => void refetch()}
        />
      </div>
    );
  }

  if (attempt.status === 'active') {
    return (
      <div
        role="status"
        aria-busy="true"
        aria-label={tCommon('loading')}
        className="mx-auto w-full max-w-3xl space-y-6"
      >
        <Skeleton className="h-56 w-full rounded-card" />
      </div>
    );
  }

  const backHref =
    attempt.kind === 'duel'
      ? ROUTES.duel
      : attempt.kind === 'legal_en'
        ? ROUTES.legalEnglish
        : isCourseStage && attempt.topicId
          ? ROUTES.courseTopic(attempt.topicId)
          : ROUTES.tests;
  const backLabel =
    attempt.kind === 'duel'
      ? t('backToDuel')
      : attempt.kind === 'legal_en'
        ? t('backToLegalEnglish')
        : isCourseStage && attempt.topicId
          ? t('backToCourse')
          : t('backToTopics');

  const duel = duelQuery.data;

  return (
    <div className="mx-auto w-full max-w-3xl space-y-6">
      <Button asChild variant="ghost" size="sm">
        <Link href={backHref}>
          <ArrowLeft className="size-4" aria-hidden="true" />
          <span>{backLabel}</span>
        </Link>
      </Button>

      {isDuelAttempt && duelSlug ? (
        duelQuery.isLoading ? (
          <Skeleton className="h-44 w-full rounded-card" />
        ) : duelQuery.isError ? (
          <ErrorState
            title={tDuel('loadError')}
            retryLabel={tCommon('retry')}
            onRetry={() => void duelQuery.refetch()}
          />
        ) : duel ? (
          duel.status === 'finished' ? (
            <DuelResult duel={duel} />
          ) : (
            <Card>
              <CardHeader className="border-b border-border pb-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <CardTitle>{tDuel('title')}</CardTitle>
                  <DuelStatusBadge status={duel.status} />
                </div>
              </CardHeader>
              <CardContent className="pt-6">
                {duel.status === 'waiting' && duel.me?.seat === 1 ? (
                  <ShareDuelBox slug={duel.slug} />
                ) : (
                  <Button asChild variant="outline">
                    <Link href={ROUTES.duelRoom(duel.slug)}>{tDuel('viewDuel')}</Link>
                  </Button>
                )}
              </CardContent>
            </Card>
          )
        ) : null
      ) : null}

      <ResultSummary attempt={attempt} />

      {certificateCode ? (
        <Card className="border-accent/40 bg-accent-soft/40">
          <CardHeader className="space-y-2 pb-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Award className="size-5 text-accent" aria-hidden="true" />
                <CardTitle>{t('certificateIssuedTitle')}</CardTitle>
              </div>
              <Badge variant="accent" className="tabular-nums">
                {certificateCode}
              </Badge>
            </div>
            <CardDescription className="text-foreground">
              {t('certificateIssuedDescription')}
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap items-center gap-2 pt-0">
            <Button asChild size="sm">
              <Link href={ROUTES.certificate(certificateCode)}>{t('viewCertificate')}</Link>
            </Button>
            {matchingCertificate ? (
              <DownloadCertificateButtons certificate={matchingCertificate} />
            ) : null}
          </CardContent>
        </Card>
      ) : null}

      <AttemptReview items={attempt.items} />
    </div>
  );
}
