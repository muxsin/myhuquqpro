'use client';

import { ArrowLeft } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { createElement } from 'react';
import {
  StagePill,
  useCourseWorkspace,
  type CourseWorkspaceResponse,
} from '@/entities/course-progress';
import { LectureBody } from '@/entities/lecture';
import { useSession } from '@/entities/session';
import { getTopicIcon } from '@/entities/topic';
import { ApiError } from '@/shared/api';
import { ROUTES } from '@/shared/config';
import { Link } from '@/shared/i18n';
import { pickI18nText } from '@/shared/lib';
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  EmptyState,
  ErrorState,
  Skeleton,
} from '@/shared/ui';
import { CourseStages } from '@/widgets/course-stages';

export type CourseWorkspaceViewProps = Readonly<{
  topicId: string;
  initialData?: CourseWorkspaceResponse | undefined;
}>;

export function CourseWorkspaceView({ topicId, initialData }: CourseWorkspaceViewProps) {
  const locale = useLocale();
  const t = useTranslations('courseViews.workspace');
  const tCommon = useTranslations('common');
  const { user, isLoading: isSessionLoading } = useSession();

  const {
    data: workspace,
    isPending,
    isError,
    error,
    refetch,
  } = useCourseWorkspace(topicId, {
    initialData,
    enabled: !isSessionLoading,
    userKey: user?.id ?? 'guest',
  });

  if (isPending) {
    return (
      <div
        role="status"
        aria-busy="true"
        aria-label={tCommon('loading')}
        className="mx-auto w-full max-w-4xl space-y-6"
      >
        <Skeleton className="h-8 w-36" />
        <Skeleton className="h-40 w-full rounded-card" />
        <Skeleton className="h-72 w-full rounded-card" />
        <div className="grid gap-4 lg:grid-cols-3">
          <Skeleton className="h-48 w-full rounded-card" />
          <Skeleton className="h-48 w-full rounded-card" />
          <Skeleton className="h-48 w-full rounded-card" />
        </div>
      </div>
    );
  }

  if (isError || !workspace) {
    if (error instanceof ApiError && error.status === 404) {
      return (
        <div className="mx-auto w-full max-w-4xl">
          <EmptyState
            titleAs="h1"
            title={t('notFoundTitle')}
            description={t('notFoundDescription')}
            action={
              <Button asChild variant="outline">
                <Link href={ROUTES.course}>{t('backToCourse')}</Link>
              </Button>
            }
          />
        </div>
      );
    }

    return (
      <div className="mx-auto w-full max-w-4xl">
        <ErrorState
          titleAs="h1"
          title={t('loadError')}
          retryLabel={tCommon('retry')}
          onRetry={() => void refetch()}
        />
      </div>
    );
  }

  const title = pickI18nText(workspace.topic.name, locale);
  const description = pickI18nText(workspace.topic.description, locale);

  return (
    <div className="mx-auto w-full max-w-4xl space-y-8">
      <Button asChild variant="ghost" size="sm">
        <Link href={ROUTES.course}>
          <ArrowLeft className="size-4" aria-hidden="true" />
          <span>{t('backToCourse')}</span>
        </Link>
      </Button>

      <Card>
        <CardHeader className="gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="inline-flex size-11 items-center justify-center rounded-xl bg-primary-soft text-primary-soft-foreground">
              {createElement(getTopicIcon(workspace.topic.icon), {
                className: 'size-5',
                'aria-hidden': true,
              })}
            </span>
            {workspace.certificateCode ? (
              <StagePill status="certified" label={t('certifiedPill')} />
            ) : null}
          </div>
          <div className="space-y-1.5">
            <h1 className="text-h2 text-foreground">{title}</h1>
            <CardDescription>{description}</CardDescription>
          </div>
        </CardHeader>
      </Card>

      <section aria-label={t('lectureTitle')} className="space-y-4">
        <h2 className="text-h3 text-foreground">{t('lectureTitle')}</h2>
        {workspace.lectures.length === 0 ? (
          <EmptyState title={t('lecturesEmpty')} />
        ) : (
          <Card>
            <CardContent className="pt-6">
              <LectureBody lectures={workspace.lectures} />
            </CardContent>
          </Card>
        )}
      </section>

      <CourseStages
        topicId={workspace.topic.id}
        progress={workspace.progress}
        stages={workspace.stages}
        certificateCode={workspace.certificateCode}
      />
    </div>
  );
}
