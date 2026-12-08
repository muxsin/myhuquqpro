'use client';

import { ChevronRight } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { ROUTES } from '@/shared/config';
import { Link } from '@/shared/i18n';
import { cn, formatShortDate } from '@/shared/lib';
import { Card, CardContent } from '@/shared/ui';
import { isPro, type ProUserCheck } from '../model/is-pro';

export type ProSubscriptionTileProps = Readonly<
  ProUserCheck & {
    className?: string | undefined;
  }
>;

export function ProSubscriptionTile({ role, proUntil, className }: ProSubscriptionTileProps) {
  const tPro = useTranslations('pro');
  const tProfile = useTranslations('profile');

  const active = isPro({ role, proUntil });
  const formattedDate = proUntil ? formatShortDate(proUntil) : '';
  const statusText = active
    ? formattedDate
      ? tPro('activeUntil', { date: formattedDate })
      : tPro('active')
    : tPro('free');

  return (
    <Link
      href={ROUTES.pro}
      className={cn(
        'group block rounded-card focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring',
        className,
      )}
    >
      <Card
        className={cn(
          'transition-colors duration-300 ease-out group-hover:border-primary/40',
          active && 'border-accent/30 bg-accent-soft/30',
        )}
      >
        <CardContent className="flex items-center justify-between gap-3 pt-6">
          <div className="min-w-0 space-y-1">
            <p className="text-label-m text-muted-foreground">{tProfile('subscriptionLabel')}</p>
            <p
              className={cn(
                'text-body-l tabular-nums',
                active ? 'text-accent-soft-foreground' : 'text-foreground',
              )}
            >
              {statusText}
            </p>
          </div>
          <ChevronRight
            className="size-5 shrink-0 text-muted-foreground transition-transform duration-300 ease-out group-hover:translate-x-0.5"
            aria-hidden="true"
          />
        </CardContent>
      </Card>
    </Link>
  );
}
