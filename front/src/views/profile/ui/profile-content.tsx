'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { useSession } from '@/entities/session';
import { CoinBalance, RankBadge } from '@/entities/user';
import { LogoutButton } from '@/features/logout';
import { ROUTES } from '@/shared/config';
import { Link } from '@/shared/i18n';
import { formatThinSpace } from '@/shared/lib';
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, Progress } from '@/shared/ui';
import { CertificateList } from '@/widgets/certificate-list';
import { ProfileEditForm } from './profile-edit-form';

export function ProfileContent() {
  const t = useTranslations('profile');
  const tNav = useTranslations('nav');
  const tPractice = useTranslations('practice');
  const { user } = useSession();
  const [renderedAt] = useState(() => Date.now());

  if (!user) {
    return null;
  }

  const isPro =
    user.role === 'admin' ||
    Boolean(user.proUntil && new Date(user.proUntil).getTime() > renderedAt);

  const nextMinXp = user.rank.nextMinXp;
  const rankProgressPercent =
    nextMinXp === null
      ? 100
      : Math.min(
          100,
          Math.max(
            0,
            Math.round(
              ((user.xp - user.rank.minXp) / Math.max(1, nextMinXp - user.rank.minXp)) * 100,
            ),
          ),
        );
  const xpRemaining = nextMinXp !== null ? Math.max(0, nextMinXp - user.xp) : 0;
  const bestGradeLabel =
    user.bestGrade === 'not_ready' ? tPractice('gradeNotReady') : user.bestGrade;
  const bestGradeVariant =
    user.bestPercent === null
      ? 'neutral'
      : user.bestPercent >= 70
        ? 'success'
        : user.bestPercent >= 50
          ? 'warning'
          : 'destructive';

  return (
    <section className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <Card>
        <CardHeader className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0 space-y-1.5">
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <h1 className="min-w-0 max-w-full [overflow-wrap:anywhere] text-h2 text-foreground">
                {user.name.trim() || user.email || tNav('profile')}
              </h1>
              {user.role === 'admin' ? <Badge variant="info">{t('adminBadge')}</Badge> : null}
              <Badge variant={isPro ? 'accent' : 'neutral'}>
                {isPro ? t('proActive') : t('freePlan')}
              </Badge>
            </div>
            {user.email ? (
              <p className="truncate text-body2-s text-muted-foreground">{user.email}</p>
            ) : null}
          </div>
          <LogoutButton className="w-full shrink-0 sm:w-auto" />
        </CardHeader>
      </Card>

      <div aria-label={t('statsTitle')} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <p className="text-label-m text-muted-foreground">{t('coinsLabel')}</p>
          </CardHeader>
          <CardContent>
            <CoinBalance coins={user.coins} variant="soft" />
          </CardContent>
        </Card>

        <Card className="sm:col-span-2 lg:col-span-1">
          <CardHeader className="pb-2">
            <p className="text-label-m text-muted-foreground">{t('rankLabel')}</p>
          </CardHeader>
          <CardContent className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-1.5">
              <RankBadge icon={user.rank.icon} label={user.rank.label} size="sm" />
              <span className="text-label-m text-muted-foreground tabular-nums">
                {formatThinSpace(user.xp)} {t('xpLabel')}
              </span>
            </div>
            <Progress value={rankProgressPercent} aria-label={user.rank.label} />
            <p className="text-label-s text-muted-foreground tabular-nums">
              {user.rank.nextLabel && nextMinXp !== null
                ? t('nextRankProgress', {
                    label: user.rank.nextLabel,
                    remaining: formatThinSpace(xpRemaining),
                  })
                : t('maxRankReached')}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <p className="text-label-m text-muted-foreground">{t('attemptsLabel')}</p>
          </CardHeader>
          <CardContent>
            <p className="text-h3 text-foreground tabular-nums">
              {formatThinSpace(user.attemptsCount)}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <p className="text-label-m text-muted-foreground">{t('bestResultLabel')}</p>
          </CardHeader>
          <CardContent className="flex flex-wrap items-center gap-2">
            <p className="text-h3 text-foreground tabular-nums">
              {user.bestPercent !== null ? `${user.bestPercent}%` : '—'}
            </p>
            {bestGradeLabel ? (
              <Badge variant={bestGradeVariant} size="sm">
                {bestGradeLabel}
              </Badge>
            ) : null}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{t('shortcutsTitle')}</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-3 sm:flex-row">
          <Button asChild variant="outline">
            <Link href={ROUTES.profileResults}>{t('resultsLink')}</Link>
          </Button>
          <Button asChild variant="outline">
            <Link href={ROUTES.profileMistakes}>{t('mistakesLink')}</Link>
          </Button>
        </CardContent>
      </Card>

      <CertificateList />

      <Card>
        <CardHeader>
          <CardTitle>{t('editTitle')}</CardTitle>
        </CardHeader>
        <CardContent>
          <ProfileEditForm key={`${user.name}:${user.locale}`} user={user} />
        </CardContent>
      </Card>
    </section>
  );
}
