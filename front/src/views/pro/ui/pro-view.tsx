'use client';

import { useTranslations } from 'next-intl';
import { useSession } from '@/entities/session';
import { isPro, ProBadge } from '@/entities/user';
import { BuyProWithCoinsCard } from '@/features/buy-pro-with-coins';
import { ProOffer } from '@/features/redeem-pro-code';
import { cn, formatShortDate } from '@/shared/lib';
import { Card, CardContent, CardHeader, CardTitle, ErrorState, Skeleton } from '@/shared/ui';

export function ProView() {
  const t = useTranslations('pro');
  const tCommon = useTranslations('common');
  const { user, isLoading, isError, refetch } = useSession();

  const hasPro = isPro(user);
  const formattedDate = user?.proUntil ? formatShortDate(user.proUntil) : '';
  const statusText = hasPro
    ? formattedDate
      ? t('activeUntil', { date: formattedDate })
      : t('active')
    : t('free');

  return (
    <div className="mx-auto w-full max-w-4xl space-y-6">
      <div className="space-y-1.5">
        <h1 className="text-h2 text-foreground">{t('pageTitle')}</h1>
        <p className="text-body-s text-muted-foreground">{t('pageSubtitle')}</p>
      </div>

      {isLoading ? (
        <div role="status" aria-busy="true" aria-label={tCommon('loading')} className="space-y-4">
          <Skeleton className="h-24 w-full rounded-card" />
          <div className="grid gap-6 lg:grid-cols-2">
            <Skeleton className="h-72 w-full rounded-card" />
            <Skeleton className="h-48 w-full rounded-card" />
          </div>
        </div>
      ) : isError ? (
        <ErrorState
          title={t('errors.generic')}
          retryLabel={tCommon('retry')}
          onRetry={() => void refetch()}
        />
      ) : user ? (
        <>
          <Card className={cn(hasPro && 'border-accent/30 bg-accent-soft/30')}>
            <CardContent className="flex flex-wrap items-center justify-between gap-3 pt-6">
              <div className="space-y-1">
                <p className="text-label-m text-muted-foreground">{t('statusLabel')}</p>
                <p
                  className={cn(
                    'text-subtitle-m tabular-nums',
                    hasPro ? 'text-accent-soft-foreground' : 'text-foreground',
                  )}
                >
                  {statusText}
                </p>
              </div>
              <ProBadge active={hasPro} />
            </CardContent>
          </Card>

          <div className="grid items-start gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>{t('redeemTitle')}</CardTitle>
              </CardHeader>
              <CardContent>
                <ProOffer />
              </CardContent>
            </Card>

            <BuyProWithCoinsCard coins={user.coins} />
          </div>
        </>
      ) : (
        <Card className="max-w-2xl">
          <CardHeader>
            <CardTitle>{t('redeemTitle')}</CardTitle>
          </CardHeader>
          <CardContent>
            <ProOffer />
          </CardContent>
        </Card>
      )}
    </div>
  );
}
