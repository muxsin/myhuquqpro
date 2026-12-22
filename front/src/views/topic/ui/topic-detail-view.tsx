'use client';

import { ArrowLeft } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { createElement } from 'react';
import { getTopicIcon, useTopics, type TopicSummary } from '@/entities/topic';
import { StartAttemptForm } from '@/features/start-attempt';
import { ROUTES } from '@/shared/config';
import { Link } from '@/shared/i18n';
import { pickI18nText } from '@/shared/lib';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  EmptyState,
  ErrorState,
  Skeleton,
} from '@/shared/ui';

export type TopicDetailViewProps = Readonly<{
  topicId: string;
  initialTopics?: readonly TopicSummary[] | undefined;
}>;

export function TopicDetailView({ topicId, initialTopics }: TopicDetailViewProps) {
  const locale = useLocale();
  const t = useTranslations('testsViews.topicDetail');
  const tTopics = useTranslations('testsViews.topics');
  const tPractice = useTranslations('practice');
  const tCommon = useTranslations('common');

  const { topics, isLoading, isError, refetch } = useTopics(
    initialTopics ? { initialData: { topics: [...initialTopics] } } : undefined,
  );
  const topic = topics.find((item) => item.id === topicId);

  if (isLoading) {
    return (
      <div
        role="status"
        aria-busy="true"
        aria-label={tCommon('loading')}
        className="mx-auto w-full max-w-2xl space-y-4"
      >
        <Skeleton className="h-8 w-36" />
        <Skeleton className="h-56 w-full rounded-card" />
      </div>
    );
  }

  if (isError) {
    return (
      <div className="mx-auto w-full max-w-2xl">
        <ErrorState
          titleAs="h1"
          title={tTopics('topicsLoadError')}
          retryLabel={tCommon('retry')}
          onRetry={() => void refetch()}
        />
      </div>
    );
  }

  if (!topic) {
    return (
      <div className="mx-auto w-full max-w-2xl">
        <EmptyState
          titleAs="h1"
          title={t('notFoundTitle')}
          description={t('notFoundDescription')}
          action={
            <Button asChild variant="outline">
              <Link href={ROUTES.tests}>{t('backToTopics')}</Link>
            </Button>
          }
        />
      </div>
    );
  }

  return (
    <section className="mx-auto w-full max-w-2xl space-y-4">
      <Button asChild variant="ghost" size="sm">
        <Link href={ROUTES.tests}>
          <ArrowLeft className="size-4" aria-hidden="true" />
          <span>{t('backToTopics')}</span>
        </Link>
      </Button>

      <Card>
        <CardHeader className="gap-4">
          <div className="flex items-center justify-between gap-3">
            <span className="inline-flex size-11 items-center justify-center rounded-xl bg-primary-soft text-primary-soft-foreground">
              {createElement(getTopicIcon(topic.icon), {
                className: 'size-5',
                'aria-hidden': true,
              })}
            </span>
            <Badge variant="neutral" className="tabular-nums">
              {tPractice('questionCount', { count: topic.practiceCount })}
            </Badge>
          </div>
          <div className="space-y-1.5">
            <h1 className="text-h2 text-foreground">{pickI18nText(topic.name, locale)}</h1>
            <CardDescription>{pickI18nText(topic.description, locale)}</CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          <StartAttemptForm kind="practice" topicId={topic.id} />
        </CardContent>
      </Card>
    </section>
  );
}
