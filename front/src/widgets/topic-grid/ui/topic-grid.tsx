'use client';

import { useTranslations } from 'next-intl';
import type { TimerChoice } from '@/entities/attempt';
import { TopicCard, useTopics, type TopicSummary } from '@/entities/topic';
import { ROUTES } from '@/shared/config';
import { Link } from '@/shared/i18n';
import { cn } from '@/shared/lib';
import { Button, EmptyState, ErrorState, Skeleton } from '@/shared/ui';
import { TopicPracticeButton } from './topic-practice-button';

export type TopicGridProps = Readonly<{
  initialTopics?: readonly TopicSummary[] | undefined;
  timerMinutes?: TimerChoice | undefined;
  className?: string | undefined;
}>;

export function TopicGrid({ initialTopics, timerMinutes = 30, className }: TopicGridProps) {
  const t = useTranslations('topicGrid');
  const tHome = useTranslations('home');
  const tPractice = useTranslations('practice');
  const tCommon = useTranslations('common');

  const { topics, isLoading, isError, refetch } = useTopics(
    initialTopics !== undefined ? { initialData: { topics: [...initialTopics] } } : undefined,
  );

  return (
    <section className={cn('space-y-4', className)}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-h2 text-foreground">{t('title')}</h2>
        <Button asChild variant="outline" size="sm">
          <Link href={ROUTES.tests}>{tHome('startTest')}</Link>
        </Button>
      </div>

      {isLoading ? (
        <div
          role="status"
          aria-busy="true"
          aria-label={tCommon('loading')}
          className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3"
        >
          {Array.from({ length: 6 }, (_, index) => (
            <Skeleton key={index} className="h-48 w-full rounded-card" />
          ))}
        </div>
      ) : isError ? (
        <ErrorState
          title={t('loadError')}
          retryLabel={tCommon('retry')}
          onRetry={() => void refetch()}
        />
      ) : topics.length === 0 ? (
        <EmptyState title={t('emptyTitle')} description={t('emptyDescription')} />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {topics.map((topic) => (
            <TopicCard
              key={topic.id}
              topic={topic}
              questionCountLabel={tPractice('questionCount', { count: topic.practiceCount })}
              actionSlot={
                <div className="flex items-center gap-2 pt-1">
                  <TopicPracticeButton topicId={topic.id} timerMinutes={timerMinutes} />
                  <Button asChild variant="outline" size="sm" className="flex-1">
                    <Link href={ROUTES.topicDetail(topic.id)}>{t('detailsButton')}</Link>
                  </Button>
                </div>
              }
            />
          ))}
        </div>
      )}
    </section>
  );
}
