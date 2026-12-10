'use client';

import { useQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import {
  attemptKeys,
  getActiveAttempt,
  type ActiveAttemptResponse,
  type LeaderboardResponse,
} from '@/entities/attempt';
import { TopicCard, useTopics, type TopicSummary } from '@/entities/topic';
import { StartAttemptForm } from '@/features/start-attempt';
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
  EmptyState,
  ErrorState,
  Skeleton,
} from '@/shared/ui';
import { LeaderboardList } from '@/widgets/leaderboard';

export type TopicsViewProps = Readonly<{
  initialTopics?: readonly TopicSummary[] | undefined;
  initialLeaderboard?: LeaderboardResponse | undefined;
  hasAttemptCookie?: boolean | undefined;
}>;

export function TopicsView({
  initialTopics,
  initialLeaderboard,
  hasAttemptCookie,
}: TopicsViewProps) {
  const t = useTranslations('testsViews.topics');
  const tPractice = useTranslations('practice');
  const tCommon = useTranslations('common');

  const { topics, isLoading, isError, refetch } = useTopics(
    initialTopics ? { initialData: { topics: [...initialTopics] } } : undefined,
  );
  const { data: activeData } = useQuery<ActiveAttemptResponse>({
    queryKey: attemptKeys.active(),
    queryFn: ({ signal }) => getActiveAttempt({ signal }),
    enabled: hasAttemptCookie !== false,
    retry: false,
  });

  const activeAttempt =
    activeData?.attempt && activeData.attempt.status === 'active' ? activeData.attempt : null;

  return (
    <div className="space-y-8">
      <div className="space-y-1">
        <h1 className="text-h2 text-foreground">{t('title')}</h1>
      </div>

      {activeAttempt ? (
        <Card className="border-primary/30 bg-primary-soft">
          <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1">
              <CardTitle>{t('resumeTitle')}</CardTitle>
              <CardDescription className="text-primary-soft-foreground">
                {tPractice(`kindLabels.${activeAttempt.kind}`)}
              </CardDescription>
            </div>
            <Button asChild className="w-full sm:w-auto">
              <Link href={ROUTES.testAttempt(activeAttempt.id)}>{t('resumeAction')}</Link>
            </Button>
          </CardHeader>
        </Card>
      ) : null}

      <div className="grid gap-4 md:grid-cols-2">
        <Card className="flex flex-col justify-between">
          <CardHeader className="space-y-1">
            <CardTitle>{t('demoTitle')}</CardTitle>
            <CardDescription>{t('demoDescription')}</CardDescription>
          </CardHeader>
          <CardContent>
            <StartAttemptForm
              kind="demo"
              showTimerSelect={false}
              buttonLabel={tPractice('startDemoButton')}
            />
          </CardContent>
        </Card>

        <Card className="flex flex-col justify-between">
          <CardHeader className="space-y-1.5">
            <div className="flex items-center gap-2">
              <Badge variant="accent" size="sm">
                {tPractice('kindLabels.exam')}
              </Badge>
            </div>
            <CardTitle>{t('examTitle')}</CardTitle>
            <CardDescription>{t('examDescription')}</CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild className="w-full sm:w-auto">
              <Link href={ROUTES.exam}>{t('examAction')}</Link>
            </Button>
          </CardContent>
        </Card>
      </div>

      <section className="space-y-4">
        <h2 className="text-h3 text-foreground">{t('topicsTitle')}</h2>

        {isLoading ? (
          <div
            role="status"
            aria-busy="true"
            aria-label={tCommon('loading')}
            className="grid gap-4 md:grid-cols-2 lg:grid-cols-3"
          >
            {Array.from({ length: 6 }, (_, idx) => (
              <Skeleton key={idx} className="h-44 w-full rounded-card" />
            ))}
          </div>
        ) : isError ? (
          <ErrorState
            title={t('topicsLoadError')}
            retryLabel={tCommon('retry')}
            onRetry={() => void refetch()}
          />
        ) : topics.length === 0 ? (
          <EmptyState title={t('topicsEmpty')} />
        ) : (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {topics.map((topic) => (
              <TopicCard
                key={topic.id}
                topic={topic}
                questionCountLabel={tPractice('questionCount', { count: topic.practiceCount })}
                href={ROUTES.topicDetail(topic.id)}
              />
            ))}
          </div>
        )}
      </section>

      <LeaderboardList initialData={initialLeaderboard} />
    </div>
  );
}
