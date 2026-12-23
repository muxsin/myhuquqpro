'use client';

import dynamic from 'next/dynamic';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { ShopItemCard, type ShopItem } from '@/entities/shop-item';
import { ROUTES } from '@/shared/config';
import { Link } from '@/shared/i18n';
import { cn } from '@/shared/lib';
import { Button } from '@/shared/ui';
import { pickMaterials } from '../model/pick-materials';

const OrderDialog = dynamic(
  () => import('@/features/order-shop-item').then((mod) => mod.OrderDialog),
  { ssr: false },
);

export type ShopPicksProps = Readonly<{
  items: readonly ShopItem[];
  limit: 3 | 4;
  compact?: boolean | undefined;
}>;

export function ShopPicks({ items, limit, compact = false }: ShopPicksProps) {
  const t = useTranslations('shopPicks');
  const [order, setOrder] = useState<{ item: ShopItem; trigger: HTMLButtonElement } | null>(null);
  const picks = pickMaterials(items, limit);

  if (picks.length === 0) {
    return null;
  }

  return (
    <section aria-labelledby="shop-picks-heading" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2
          id="shop-picks-heading"
          className={cn('text-foreground', compact ? 'text-h3' : 'text-h2')}
        >
          {t('title')}
        </h2>
        <Button asChild variant="outline">
          <Link href={ROUTES.shop}>{t('allLink')}</Link>
        </Button>
      </div>

      <div
        className={cn(
          'grid grid-cols-1 gap-4',
          limit === 4 ? 'md:grid-cols-2 xl:grid-cols-4' : 'md:grid-cols-3',
        )}
      >
        {picks.map((item) => (
          <ShopItemCard
            key={item.id}
            item={item}
            onOrder={(picked, trigger) => setOrder({ item: picked, trigger })}
          />
        ))}
      </div>

      {order ? (
        <OrderDialog
          item={order.item}
          returnFocusTo={order.trigger}
          open
          onOpenChange={() => setOrder(null)}
        />
      ) : null}
    </section>
  );
}
