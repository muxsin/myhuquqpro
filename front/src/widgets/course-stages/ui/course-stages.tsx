'use client';

import { useQuery } from '@tanstack/react-query';
import { Award, Lock } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { attemptKeys, getActiveAttempt, type ActiveAttemptResponse } from '@/entities/attempt';
import { StagePill, type CourseProgress, type CourseStagesView } from '@/entities/course-progress';
import { useSession } from '@/entities/session';
import { MarkLectureReadButton } from '@/features/mark-lecture-read';
import { StartCourseStageButton } from '@/features/start-course-stage';
import {
  COURSE_S2_PASS_PERCENT,
  COURSE_S2_QUESTION_COUNT,
  COURSE_S3_MINUTES,
  COURSE_S3_PASS_PERCENT,
  COURSE_S3_QUESTION_COUNT,
  ROUTES,
} from '@/shared/config';
import { Link } from '@/shared/i18n';
import { cn } from '@/shared/lib';
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Skeleton,
} from '@/shared/ui';

export type CourseStagesProps = Readonly<{
  topicId: string;
  progress: CourseProgress;
  stages: CourseStagesView;
  certificateCode: string | null;
  className?: string | undefined;
}>;

export function CourseStages({
  topicId,
  progress,
  stages,
  certificateCode,
  className,
}: CourseStagesProps) {
  const t = useTranslations('course');
  const tCommon = useTranslations('common');
  const { user, isLoading: isSessionLoading } = useSession();

  const { data: activeData } = useQuery<ActiveAttemptResponse>({
    queryKey: attemptKeys.active(),
    queryFn: ({ signal }) => getActiveAttempt({ signal }),
    enabled: Boolean(user),
    retry: false,
  });

  const activeAttempt =
    activeData?.attempt && activeData.attempt.status === 'active' ? activeData.attempt : null;

  const activeStage2 =
    activeAttempt && activeAttempt.kind === 'course_s2' && activeAttempt.topicId === topicId
      ? activeAttempt
      : null;

  const activeStage3 =
    activeAttempt && activeAttempt.kind === 'course_s3' && activeAttempt.topicId === topicId
      ? activeAttempt
      : null;

  const otherActiveAttempt = activeAttempt && !activeStage2 && !activeStage3 ? activeAttempt : null;

  const hasEmptyProfileName = Boolean(user && user.name.trim().length === 0);
  const stage3LockReason = hasEmptyProfileName
    ? t('errors.profileNameRequired')
    : t('stage3LockReason', { passPercent: COURSE_S2_PASS_PERCENT });

  return (
    <section aria-label={t('stagesTitle')} className={cn('space-y-4', className)}>
      <h2 className="text-h3 text-foreground">{t('stagesTitle')}</h2>

      {otherActiveAttempt ? (
        <Card className="border-primary/30 bg-primary-soft">
          <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1">
              <CardTitle>{t('otherActiveTitle')}</CardTitle>
              <CardDescription className="text-primary-soft-foreground">
                {t('otherActiveDescription')}
              </CardDescription>
            </div>
            <Button asChild className="w-full sm:w-auto">
              <Link href={ROUTES.testAttempt(otherActiveAttempt.id)}>{t('resumeStage')}</Link>
            </Button>
          </CardHeader>
        </Card>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="flex flex-col justify-between">
          <CardHeader className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-label-m text-muted-foreground">{t('stage1Badge')}</span>
              <StagePill
                status={stages.s1Read ? 'done' : 'open'}
                label={stages.s1Read ? t('stageReadDone') : t('stageOpen')}
              />
            </div>
            <div className="space-y-1">
              <CardTitle>{t('stage1Title')}</CardTitle>
              <CardDescription>{t('stage1Description')}</CardDescription>
            </div>
          </CardHeader>

          <CardContent className="pt-0">
            {isSessionLoading ? (
              <Skeleton
                role="status"
                aria-busy="true"
                aria-label={tCommon('loading')}
                className="h-10 w-36 rounded-control"
              />
            ) : !user ? (
              <Button asChild variant="outline" className="w-full sm:w-auto">
                <Link href={ROUTES.login}>{t('signInAction')}</Link>
              </Button>
            ) : (
              <MarkLectureReadButton
                topicId={topicId}
                isRead={stages.s1Read}
                className="w-full sm:w-auto"
              />
            )}
          </CardContent>
        </Card>

        <Card className="flex flex-col justify-between">
          <CardHeader className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-label-m text-muted-foreground">{t('stage2Badge')}</span>
              <StagePill
                status={stages.s2Passed ? 'done' : stages.s2Unlocked ? 'open' : 'locked'}
                label={
                  stages.s2Passed
                    ? t('stagePassed')
                    : stages.s2Unlocked
                      ? t('stageOpen')
                      : t('stageLocked')
                }
              />
            </div>
            <div className="space-y-1">
              <CardTitle>{t('stage2Title')}</CardTitle>
              <CardDescription>
                {t('stage2Meta', {
                  count: COURSE_S2_QUESTION_COUNT,
                  passPercent: COURSE_S2_PASS_PERCENT,
                })}
              </CardDescription>
            </div>
            {progress.s2Best !== null ? (
              <p className="text-body2-m text-foreground tabular-nums">
                {t('bestScore', { percent: progress.s2Best })}
              </p>
            ) : null}
          </CardHeader>

          <CardContent className="space-y-3 pt-0">
            {!stages.s2Unlocked ? (
              <p className="flex items-start gap-2 rounded-control border border-border bg-secondary px-3 py-2 text-body2-s text-muted-foreground">
                <Lock className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                <span>{user ? t('stage2LockReason') : t('signInLockReason')}</span>
              </p>
            ) : null}

            {isSessionLoading ? (
              <Skeleton className="h-10 w-36 rounded-control" />
            ) : activeStage2 ? (
              <Button asChild className="w-full sm:w-auto">
                <Link href={ROUTES.testAttempt(activeStage2.id)}>{t('resumeStage')}</Link>
              </Button>
            ) : !user ? (
              <Button asChild variant="outline" className="w-full sm:w-auto">
                <Link href={ROUTES.login}>{t('signInAction')}</Link>
              </Button>
            ) : (
              <StartCourseStageButton
                kind="course_s2"
                topicId={topicId}
                label={stages.s2Passed ? t('retakeStage') : t('startStage2')}
                disabled={!stages.s2Unlocked}
                disabledReason={t('stage2LockReason')}
              />
            )}
          </CardContent>
        </Card>

        <Card className="flex flex-col justify-between">
          <CardHeader className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-label-m text-muted-foreground">{t('stage3Badge')}</span>
              <StagePill
                status={stages.s3Passed ? 'done' : stages.s3Unlocked ? 'open' : 'locked'}
                label={
                  stages.s3Passed
                    ? t('stagePassed')
                    : stages.s3Unlocked
                      ? t('stageOpen')
                      : t('stageLocked')
                }
              />
            </div>
            <div className="space-y-1">
              <CardTitle>{t('stage3Title')}</CardTitle>
              <CardDescription>
                {t('stage3Meta', {
                  count: COURSE_S3_QUESTION_COUNT,
                  minutes: COURSE_S3_MINUTES,
                  passPercent: COURSE_S3_PASS_PERCENT,
                })}
              </CardDescription>
            </div>
            {progress.s3Best !== null ? (
              <p className="text-body2-m text-foreground tabular-nums">
                {t('bestScore', { percent: progress.s3Best })}
              </p>
            ) : null}
          </CardHeader>

          <CardContent className="space-y-3 pt-0">
            {!stages.s3Unlocked ? (
              <p className="flex items-start gap-2 rounded-control border border-border bg-secondary px-3 py-2 text-body2-s text-muted-foreground">
                <Lock className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                <span>
                  {user
                    ? t('stage3LockReason', { passPercent: COURSE_S2_PASS_PERCENT })
                    : t('signInLockReason')}
                </span>
              </p>
            ) : null}

            {hasEmptyProfileName ? (
              <div
                role="alert"
                className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-warning/30 bg-warning-soft px-3 py-2 text-body2-s text-warning-soft-foreground"
              >
                <span>{t('errors.profileNameRequired')}</span>
                <Link href={ROUTES.profile} className="font-semibold underline underline-offset-4">
                  {t('goToProfile')}
                </Link>
              </div>
            ) : null}

            {certificateCode ? (
              <Button asChild variant="soft" size="sm" className="w-full sm:w-auto">
                <Link href={ROUTES.certificate(certificateCode)}>
                  <Award className="size-4" aria-hidden="true" />
                  <span>{t('viewCertificate', { code: certificateCode })}</span>
                </Link>
              </Button>
            ) : null}

            {isSessionLoading ? (
              <Skeleton className="h-10 w-36 rounded-control" />
            ) : activeStage3 ? (
              <Button asChild className="w-full sm:w-auto">
                <Link href={ROUTES.testAttempt(activeStage3.id)}>{t('resumeStage')}</Link>
              </Button>
            ) : !user ? (
              <Button asChild variant="outline" className="w-full sm:w-auto">
                <Link href={ROUTES.login}>{t('signInAction')}</Link>
              </Button>
            ) : (
              <StartCourseStageButton
                kind="course_s3"
                topicId={topicId}
                label={stages.s3Passed ? t('retakeStage') : t('startStage3')}
                disabled={!stages.s3Unlocked || hasEmptyProfileName}
                disabledReason={stage3LockReason}
              />
            )}
          </CardContent>
        </Card>
      </div>
    </section>
  );
}
