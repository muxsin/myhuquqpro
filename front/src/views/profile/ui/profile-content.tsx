'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { useSession } from '@/entities/session';
import { LogoutButton } from '@/features/logout';
import { ROUTES } from '@/shared/config';
import { Link } from '@/shared/i18n';
import { Badge, Button, Card, CardContent, CardHeader, CardTitle } from '@/shared/ui';
import { ProfileEditForm } from './profile-edit-form';

function formatThinSpaceNumber(value: number): string {
  return value.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '\u2009');
}

export function ProfileContent() {
  const t = useTranslations('profile');
  const { user } = useSession();
  const [renderedAt] = useState(() => Date.now());

  if (!user) {
    return null;
  }

  const isPro =
    user.role === 'admin' ||
    Boolean(user.proUntil && new Date(user.proUntil).getTime() > renderedAt);

  return (
    <section className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <Card>
        <CardHeader className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0 space-y-1.5">
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <h1 className="min-w-0 max-w-full [overflow-wrap:anywhere] text-h2 text-foreground">
                {user.name}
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

      <div aria-label={t('statsTitle')} className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <p className="text-label-m text-muted-foreground">{t('attemptsLabel')}</p>
          </CardHeader>
          <CardContent>
            <p className="text-h3 text-foreground tabular-nums">
              {formatThinSpaceNumber(user.attemptsCount)}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <p className="text-label-m text-muted-foreground">{t('coinsLabel')}</p>
          </CardHeader>
          <CardContent>
            <p className="text-h3 text-foreground tabular-nums">
              {formatThinSpaceNumber(user.coins)}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <p className="text-label-m text-muted-foreground">{t('xpLabel')}</p>
          </CardHeader>
          <CardContent>
            <p className="text-h3 text-foreground tabular-nums">{formatThinSpaceNumber(user.xp)}</p>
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
