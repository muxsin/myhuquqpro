'use client';

import { useTranslations } from 'next-intl';
import { useSession } from '@/entities/session';
import { isPro, ProBadge } from '@/entities/user';
import { ROUTES } from '@/shared/config';
import { Link } from '@/shared/i18n';
import { cn, formatThinSpace } from '@/shared/lib';
import { Badge, Button, Card, CardContent, Skeleton } from '@/shared/ui';

export type QuickStatsProps = Readonly<{
  topicsCount: number;
  className?: string | undefined;
}>;

export function QuickStats({ topicsCount, className }: QuickStatsProps) {
  const t = useTranslations('quickStats');
  const tPractice = useTranslations('practice');
  const tCommon = useTranslations('common');
  const { user, isLoading } = useSession();

  const hasPro = isPro(user);
  const bestGradeLabel =
    user?.bestGrade === 'not_ready' ? tPractice('gradeNotReady') : (user?.bestGrade ?? null);

  return (
    <section aria-label={t('regionLabel')} className={cn('w-full', className)}>
      {isLoading ? (
        <div
          role="status"
          aria-busy="true"
          aria-label={tCommon('loading')}
          className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4"
        >
          <Card>
            <CardContent className="space-y-1 p-5">
              <p className="text-label-m text-muted-foreground">{t('topicsLabel')}</p>
              <p className="text-h3 text-foreground tabular-nums">
                {t('topicsValue', { count: topicsCount })}
              </p>
            </CardContent>
          </Card>
          <Skeleton className="h-24 w-full rounded-card" />
          <Skeleton className="h-24 w-full rounded-card" />
          <Skeleton className="h-24 w-full rounded-card" />
        </div>
      ) : user ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Card>
            <CardContent className="space-y-1 p-5">
              <p className="text-label-m text-muted-foreground">{t('topicsLabel')}</p>
              <p className="text-h3 text-foreground tabular-nums">
                {t('topicsValue', { count: topicsCount })}
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="space-y-1 p-5">
              <p className="text-label-m text-muted-foreground">{t('attemptsLabel')}</p>
              <p className="text-h3 text-foreground tabular-nums">
                {formatThinSpace(user.attemptsCount)}
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="space-y-1 p-5">
              <p className="text-label-m text-muted-foreground">{t('bestResultLabel')}</p>
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-h3 text-foreground tabular-nums">
                  {user.bestPercent !== null ? `${user.bestPercent}%` : '—'}
                </p>
                {bestGradeLabel ? (
                  <Badge variant="info" size="sm">
                    {bestGradeLabel}
                  </Badge>
                ) : null}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="space-y-2 p-5">
              <p className="text-label-m text-muted-foreground">{t('planLabel')}</p>
              <Link
                href={ROUTES.pro}
                className="inline-flex rounded-pill focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring"
              >
                <ProBadge active={hasPro} />
              </Link>
            </CardContent>
          </Card>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <Card>
            <CardContent className="space-y-1 p-5">
              <p className="text-label-m text-muted-foreground">{t('topicsLabel')}</p>
              <p className="text-h3 text-foreground tabular-nums">
                {t('topicsValue', { count: topicsCount })}
              </p>
            </CardContent>
          </Card>

          <Card className="md:col-span-2">
            <CardContent className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-body2-s text-muted-foreground">{t('guestPrompt')}</p>
              <div className="flex shrink-0 flex-wrap gap-2">
                <Button asChild size="sm">
                  <Link href={ROUTES.login}>{t('signInAction')}</Link>
                </Button>
                <Button asChild variant="outline" size="sm">
                  <Link href={ROUTES.tests}>{t('startAction')}</Link>
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </section>
  );
}
