'use client';

import { ArrowRight, ChevronLeft, ChevronRight, Swords } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { DuelStatusBadge, formatDuration, useMyDuels, type DuelResult } from '@/entities/duel';
import { DUEL_PAGE_SIZE_DEFAULT, ROUTES } from '@/shared/config';
import { Link } from '@/shared/i18n';
import { cn, formatShortDate } from '@/shared/lib';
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
  type BadgeProps,
} from '@/shared/ui';

const RESULT_VARIANTS: Readonly<Record<DuelResult, BadgeProps['variant']>> = {
  win: 'success',
  lose: 'destructive',
  draw: 'neutral',
};

export type MyDuelsListProps = Readonly<{
  hideCreateCta?: boolean | undefined;
  className?: string | undefined;
}>;

export function MyDuelsList({ hideCreateCta = false, className }: MyDuelsListProps) {
  const t = useTranslations('duel');
  const tCommon = useTranslations('common');
  const [page, setPage] = useState(1);

  const { data, isLoading, isError, refetch } = useMyDuels({
    page,
    size: DUEL_PAGE_SIZE_DEFAULT,
  });

  const items = data?.items ?? [];
  const total = data?.total ?? 0;
  const size = data?.size ?? DUEL_PAGE_SIZE_DEFAULT;
  const totalPages = Math.max(1, Math.ceil(total / size));

  return (
    <Card className={cn('w-full', className)}>
      <CardHeader>
        <CardTitle>{t('myDuelsTitle')}</CardTitle>
      </CardHeader>

      <CardContent className="space-y-4">
        {isLoading ? (
          <div role="status" aria-busy="true" aria-label={tCommon('loading')} className="space-y-3">
            {Array.from({ length: 3 }, (_, idx) => (
              <Skeleton key={idx} className="h-24 w-full rounded-xl" />
            ))}
          </div>
        ) : isError ? (
          <ErrorState
            title={t('myDuelsLoadError')}
            retryLabel={tCommon('retry')}
            onRetry={() => void refetch()}
          />
        ) : items.length === 0 ? (
          <EmptyState
            icon={<Swords className="size-5" aria-hidden="true" />}
            title={t('myDuelsEmptyTitle')}
            description={t('myDuelsEmptyDescription')}
            action={
              hideCreateCta ? undefined : (
                <Button asChild variant="outline">
                  <Link href={ROUTES.duel}>{t('createNewDuel')}</Link>
                </Button>
              )
            }
          />
        ) : (
          <>
            <div className="space-y-3">
              {items.map((item) => {
                const opponentLabel =
                  item.opponentName && item.opponentName.trim().length > 0
                    ? item.opponentName
                    : t('waitingOpponent');
                const createdDate = formatShortDate(item.createdAt);
                const canContinueAttempt =
                  item.mode === 'link' &&
                  item.myCorrectCount === null &&
                  item.myAttemptId !== null &&
                  (item.status === 'waiting' || item.status === 'in_progress');
                const actionHref =
                  canContinueAttempt && item.myAttemptId
                    ? ROUTES.testAttempt(item.myAttemptId)
                    : ROUTES.duelRoom(item.slug);
                const actionLabel = canContinueAttempt ? t('continuePlaying') : t('viewDuel');

                return (
                  <div
                    key={item.slug}
                    className="flex flex-col gap-3 rounded-xl border border-border bg-canvas/50 p-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="min-w-0 [overflow-wrap:anywhere] text-body-l text-foreground">
                          {opponentLabel}
                        </p>
                        <DuelStatusBadge status={item.status} size="sm" />
                        {item.result ? (
                          <Badge variant={RESULT_VARIANTS[item.result]} size="sm">
                            {t(`results.${item.result}`)}
                          </Badge>
                        ) : null}
                      </div>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-body2-s text-muted-foreground tabular-nums">
                        {item.myCorrectCount !== null ? (
                          <span>
                            {t('youTag')} {item.myCorrectCount} / {item.questionCount} (
                            {formatDuration(item.myDurationMs)})
                          </span>
                        ) : null}
                        {item.opponentCorrectCount !== null ? (
                          <span>
                            vs {item.opponentCorrectCount} / {item.questionCount} (
                            {formatDuration(item.opponentDurationMs)})
                          </span>
                        ) : null}
                        {createdDate ? <span>{createdDate}</span> : null}
                      </div>
                    </div>

                    <Button
                      asChild
                      variant="outline"
                      size="sm"
                      className="w-full shrink-0 sm:w-auto"
                    >
                      <Link href={actionHref}>
                        <span>{actionLabel}</span>
                        <ArrowRight className="size-4" aria-hidden="true" />
                      </Link>
                    </Button>
                  </div>
                );
              })}
            </div>

            {totalPages > 1 ? (
              <div className="flex items-center justify-between gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={page <= 1}
                  onClick={() => setPage((prev) => Math.max(1, prev - 1))}
                >
                  <ChevronLeft className="size-4" aria-hidden="true" />
                  <span>{t('prevPage')}</span>
                </Button>
                <span className="text-body2-s text-muted-foreground tabular-nums">
                  {t('pageIndicator', { page, totalPages })}
                </span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={page >= totalPages}
                  onClick={() => setPage((prev) => Math.min(totalPages, prev + 1))}
                >
                  <span>{t('nextPage')}</span>
                  <ChevronRight className="size-4" aria-hidden="true" />
                </Button>
              </div>
            ) : null}
          </>
        )}
      </CardContent>
    </Card>
  );
}
