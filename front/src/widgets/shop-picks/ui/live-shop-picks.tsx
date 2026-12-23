'use client';

import { useTranslations } from 'next-intl';
import { useShopItems } from '@/entities/shop-item';
import { Skeleton } from '@/shared/ui';
import { ShopPicks } from './shop-picks';

export function LiveShopPicks() {
  const tCommon = useTranslations('common');
  const { items, isPending, isError } = useShopItems();

  if (isPending) {
    return (
      <div role="status" aria-busy="true" aria-label={tCommon('loading')} className="space-y-4">
        <Skeleton className="h-10 w-full rounded-control" />
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {Array.from({ length: 3 }, (_, index) => (
            <Skeleton key={index} className="h-72 w-full rounded-card" />
          ))}
        </div>
      </div>
    );
  }

  if (isError) {
    return null;
  }

  return <ShopPicks items={items} limit={3} compact />;
}
