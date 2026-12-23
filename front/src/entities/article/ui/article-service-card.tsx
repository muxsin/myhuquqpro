'use client';

import { ExternalLink } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { ARTICLE_PAID_SERVICE_PRICE_UZS, CONTACTS } from '@/shared/config';
import { cn, formatThinSpace } from '@/shared/lib';
import { Button, Card } from '@/shared/ui';

export type ArticleServiceCardProps = Readonly<{
  layout?: 'tile' | 'banner' | undefined;
  titleAs?: 'h2' | 'h3' | undefined;
}>;

export function ArticleServiceCard({
  layout = 'tile',
  titleAs: Title = 'h3',
}: ArticleServiceCardProps) {
  const t = useTranslations('articles');
  const isTile = layout === 'tile';

  return (
    <Card
      className={cn(
        'flex flex-col justify-between gap-4 p-6',
        isTile ? 'h-full' : 'sm:flex-row sm:items-center',
      )}
    >
      <div className="space-y-1.5">
        <Title className="text-subtitle-m text-foreground">{t('paidServiceTitle')}</Title>
        <p className="text-body-l text-muted-foreground tabular-nums">
          {t('paidServicePrice', { price: formatThinSpace(ARTICLE_PAID_SERVICE_PRICE_UZS) })}
        </p>
      </div>

      <Button
        asChild
        variant="soft"
        className={cn('h-auto min-h-10 py-2 whitespace-normal', !isTile && 'sm:shrink-0')}
      >
        <a href={CONTACTS.telegramUrl} target="_blank" rel="noopener noreferrer">
          <span>{t('paidServiceAction')}</span>
          <ExternalLink className="size-4" aria-hidden="true" />
        </a>
      </Button>
    </Card>
  );
}
