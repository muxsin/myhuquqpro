'use client';

import { useInfiniteQuery } from '@tanstack/react-query';
import { ArrowRight } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { getResults, resultsKeys, type ResultsResponse } from '@/entities/attempt';
import { RequireAuth } from '@/entities/session';
import { CoinBalance } from '@/entities/user';
import { ROUTES } from '@/shared/config';
import { Link } from '@/shared/i18n';
import { formatThinSpace, pickI18nText } from '@/shared/lib';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  EmptyState,
  ErrorState,
  Skeleton,
} from '@/shared/ui';

function formatShortDate(isoDate: string): string {
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) {
    return '';
  }
  const day = String(parsed.getDate()).padStart(2, '0');
  const month = String(parsed.getMonth() + 1).padStart(2, '0');
  const year = parsed.getFullYear();
  return `${day}.${month}.${year}`;
}

function ResultsHistoryContent() {
  const locale = useLocale();
  const t = useTranslations('testsViews.resultsHistory');
  const tPractice = useTranslations('practice');
  const tCommon = useTranslations('common');

  const { data, isLoading, isError, hasNextPage, isFetchingNextPage, fetchNextPage, refetch } =
    useInfiniteQuery<ResultsResponse>({
      queryKey: resultsKeys.all,
      queryFn: ({ pageParam, signal }) =>
        getResults({
          cursor: typeof pageParam === 'string' ? pageParam : undefined,
          signal,
        }),
      initialPageParam: undefined as string | undefined,
      getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
    });

  const items = data?.pages.flatMap((page) => page.items) ?? [];

  if (isLoading) {
    return (
      <div role="status" aria-busy="true" aria-label={tCommon('loading')} className="space-y-3">
        {Array.from({ length: 4 }, (_, idx) => (
          <Skeleton key={idx} className="h-24 w-full rounded-card" />
        ))}
      </div>
    );
  }

  if (isError) {
    return (
      <ErrorState
        title={t('loadError')}
        retryLabel={tCommon('retry')}
        onRetry={() => void refetch()}
      />
    );
  }

  if (items.length === 0) {
    return (
      <EmptyState
        title={t('emptyTitle')}
        description={t('emptyDescription')}
        action={
          <Button asChild>
            <Link href={ROUTES.tests}>{t('startTests')}</Link>
          </Button>
        }
      />
    );
  }

  return (
    <div className="space-y-4">
      <div className="space-y-3">
        {items.map((item) => {
          const title = item.topicName
            ? pickI18nText(item.topicName, locale)
            : tPractice(`kindLabels.${item.kind}`);
          const percent = item.percent ?? 0;
          const gradeLabel =
            item.grade === 'not_ready' || !item.grade ? tPractice('gradeNotReady') : item.grade;
          const gradeVariant =
            percent >= 70 ? 'success' : percent >= 50 ? 'warning' : 'destructive';

          return (
            <Card key={item.id}>
              <CardHeader className="flex flex-col gap-3 pb-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0 space-y-1">
                  <CardTitle className="truncate text-body-l">{title}</CardTitle>
                  <div className="flex flex-wrap items-center gap-2 text-body2-s text-muted-foreground tabular-nums">
                    <span>{formatShortDate(item.finishedAt)}</span>
                    <span>
                      {item.correctCount} / {item.questionCount} ({percent}%)
                    </span>
                    <Badge variant={gradeVariant} size="sm">
                      {gradeLabel}
                    </Badge>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
                  <CoinBalance coins={item.coinsAwarded} size="sm" variant="soft" />
                  <Badge variant="info" size="sm" className="tabular-nums">
                    +{formatThinSpace(item.xpAwarded)} {tPractice('xpEarnedLabel')}
                  </Badge>
                  <Button asChild variant="outline" size="sm">
                    <Link href={ROUTES.result(item.id)}>
                      <span>{t('viewResult')}</span>
                      <ArrowRight className="size-4" aria-hidden="true" />
                    </Link>
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="hidden" />
            </Card>
          );
        })}
      </div>

      {hasNextPage ? (
        <div className="flex justify-center pt-2">
          <Button
            type="button"
            variant="outline"
            loading={isFetchingNextPage}
            onClick={() => void fetchNextPage()}
          >
            {t('loadMore')}
          </Button>
        </div>
      ) : null}
    </div>
  );
}

export function ResultsHistoryView() {
  const t = useTranslations('testsViews.resultsHistory');

  return (
    <RequireAuth>
      <section className="mx-auto w-full max-w-3xl space-y-6">
        <h1 className="text-h2 text-foreground">{t('title')}</h1>
        <ResultsHistoryContent />
      </section>
    </RequireAuth>
  );
}
