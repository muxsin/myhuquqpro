'use client';

import { useLocale, useTranslations } from 'next-intl';
import { createElement } from 'react';
import { StagePill, useCourseList, type CourseListResponse } from '@/entities/course-progress';
import { useSession } from '@/entities/session';
import { getTopicIcon } from '@/entities/topic';
import { ROUTES } from '@/shared/config';
import { Link } from '@/shared/i18n';
import { pickI18nText } from '@/shared/lib';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
  ErrorState,
  Skeleton,
} from '@/shared/ui';

export type CourseListViewProps = Readonly<{
  initialData?: CourseListResponse | undefined;
}>;

export function CourseListView({ initialData }: CourseListViewProps) {
  const locale = useLocale();
  const t = useTranslations('courseViews.list');
  const tCommon = useTranslations('common');
  const { user, isLoading: isSessionLoading } = useSession();

  const { topics, isPending, isError, refetch } = useCourseList({
    initialData,
    enabled: !isSessionLoading,
    userKey: user?.id ?? 'guest',
  });

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-h2 text-foreground">{t('title')}</h1>
        <p className="text-body-s text-muted-foreground">{t('subtitle')}</p>
      </div>

      {isPending ? (
        <div
          role="status"
          aria-busy="true"
          aria-label={tCommon('loading')}
          className="grid gap-4 md:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4"
        >
          {Array.from({ length: 6 }, (_, idx) => (
            <Skeleton key={idx} className="h-48 w-full rounded-card" />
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
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
          {topics.map((topic) => {
            const title = pickI18nText(topic.name, locale);
            const description = pickI18nText(topic.description, locale);
            const s2Value = topic.progress.s2Best !== null ? `${topic.progress.s2Best}%` : '—';
            const s3Value = topic.progress.s3Best !== null ? `${topic.progress.s3Best}%` : '—';

            return (
              <Link
                key={topic.id}
                href={ROUTES.courseTopic(topic.id)}
                className="block h-full rounded-card focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring"
              >
                <Card className="flex h-full flex-col justify-between transition-colors duration-200 hover:border-primary/40">
                  <CardHeader className="gap-3">
                    <div className="flex items-start justify-between gap-2">
                      <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary-soft text-primary-soft-foreground">
                        {createElement(getTopicIcon(topic.icon), {
                          className: 'size-5',
                          'aria-hidden': true,
                        })}
                      </span>
                      {topic.certificateCode ? (
                        <StagePill status="certified" label={t('certifiedPill')} />
                      ) : (
                        <StagePill
                          status="progress"
                          label={t('progressPill', { s2: s2Value, s3: s3Value })}
                        />
                      )}
                    </div>
                    <div className="space-y-1">
                      <CardTitle className="leading-snug">{title}</CardTitle>
                      <CardDescription className="line-clamp-2">{description}</CardDescription>
                    </div>
                  </CardHeader>
                  <CardContent className="hidden" />
                </Card>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
