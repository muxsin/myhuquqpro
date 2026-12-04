'use client';

import { ArrowLeft } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { attemptKeys, getAttempt, type AttemptView } from '@/entities/attempt';
import { ROUTES } from '@/shared/config';
import { Link, useRouter } from '@/shared/i18n';
import { Button, ErrorState, Skeleton } from '@/shared/ui';
import { AttemptReview } from '@/widgets/attempt-review';
import { ResultSummary } from '@/widgets/result-summary';

export type ResultViewProps = Readonly<{
  attemptId: string;
}>;

export function ResultView({ attemptId }: ResultViewProps) {
  const router = useRouter();
  const t = useTranslations('testsViews.result');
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

  return (
    <div className="mx-auto w-full max-w-3xl space-y-6">
      <Button asChild variant="ghost" size="sm">
        <Link href={ROUTES.tests}>
          <ArrowLeft className="size-4" aria-hidden="true" />
          <span>{t('backToTopics')}</span>
        </Link>
      </Button>

      <ResultSummary attempt={attempt} />
      <AttemptReview items={attempt.items} />
    </div>
  );
}
