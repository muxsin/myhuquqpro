'use client';

import { useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Suspense, useState } from 'react';
import {
  filterShopItems,
  normalizeShopFilter,
  SHOP_FILTER_CHIPS,
  ShopItemCard,
  useShopItems,
  type ShopFilterSlug,
  type ShopItem,
  type ShopResponse,
} from '@/entities/shop-item';
import { OrderDialog } from '@/features/order-shop-item';
import { ROUTES } from '@/shared/config';
import { useRouter } from '@/shared/i18n';
import { Button, EmptyState, ErrorState, Skeleton } from '@/shared/ui';

export type ShopViewProps = Readonly<{
  initialData?: ShopResponse | undefined;
  initialCategory?: ShopFilterSlug | undefined;
}>;

function ShopGridSkeleton({ loadingLabel }: { loadingLabel: string }) {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label={loadingLabel}
      className="grid gap-4 md:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4"
    >
      {Array.from({ length: 6 }, (_, index) => (
        <Skeleton key={index} className="h-56 w-full rounded-card" />
      ))}
    </div>
  );
}

function ShopCatalog({ initialData, initialCategory = 'all' }: ShopViewProps) {
  const t = useTranslations('shop');
  const tCommon = useTranslations('common');
  const router = useRouter();
  const searchParams = useSearchParams();

  const urlCategoryParam = searchParams.get('category');
  const resolvedUrlFilter =
    urlCategoryParam !== null ? normalizeShopFilter(urlCategoryParam) : initialCategory;

  const [activeFilter, setActiveFilter] = useState<ShopFilterSlug>(resolvedUrlFilter);
  const [prevUrlParam, setPrevUrlParam] = useState<string | null>(urlCategoryParam);
  const [order, setOrder] = useState<{ item: ShopItem; trigger: HTMLButtonElement } | null>(null);

  if (urlCategoryParam !== prevUrlParam) {
    setPrevUrlParam(urlCategoryParam);
    setActiveFilter(urlCategoryParam !== null ? normalizeShopFilter(urlCategoryParam) : 'all');
  }

  const { items, isPending, isError, refetch } = useShopItems({ initialData });
  const filteredItems = filterShopItems(items, activeFilter);

  const handleSelectFilter = (slug: ShopFilterSlug) => {
    setActiveFilter(slug);
    const nextHref = slug === 'all' ? ROUTES.shop : `${ROUTES.shop}?category=${slug}`;
    router.replace(nextHref, { scroll: false });
  };

  return (
    <>
      <div role="group" aria-label={t('filterLabel')} className="flex flex-wrap items-center gap-2">
        {SHOP_FILTER_CHIPS.map((chip) => {
          const isActive = activeFilter === chip.slug;
          return (
            <Button
              key={chip.slug}
              type="button"
              variant={isActive ? 'soft' : 'outline'}
              size="sm"
              aria-pressed={isActive}
              className="rounded-pill"
              onClick={() => handleSelectFilter(chip.slug)}
            >
              {t(chip.labelKey)}
            </Button>
          );
        })}
      </div>

      {isPending ? (
        <ShopGridSkeleton loadingLabel={tCommon('loading')} />
      ) : isError ? (
        <ErrorState
          title={t('loadError')}
          retryLabel={tCommon('retry')}
          onRetry={() => void refetch()}
        />
      ) : filteredItems.length === 0 ? (
        <EmptyState
          title={t('emptyTitle')}
          description={t('emptyDescription')}
          {...(activeFilter !== 'all'
            ? {
                action: (
                  <Button type="button" variant="outline" onClick={() => handleSelectFilter('all')}>
                    {t('resetFilter')}
                  </Button>
                ),
              }
            : {})}
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
          {filteredItems.map((item) => (
            <ShopItemCard
              key={item.id}
              item={item}
              onOrder={(picked, trigger) => setOrder({ item: picked, trigger })}
            />
          ))}
        </div>
      )}

      <OrderDialog
        item={order?.item ?? null}
        returnFocusTo={order?.trigger}
        open={order !== null}
        onOpenChange={(open) => {
          if (!open) {
            setOrder(null);
          }
        }}
      />
    </>
  );
}

export function ShopView({ initialData, initialCategory = 'all' }: ShopViewProps) {
  const t = useTranslations('shop');
  const tCommon = useTranslations('common');

  return (
    <div className="space-y-6">
      <div className="space-y-1.5">
        <h1 className="text-h2 text-foreground">{t('title')}</h1>
        <p className="text-body-s text-muted-foreground">{t('subtitle')}</p>
      </div>

      <Suspense fallback={<ShopGridSkeleton loadingLabel={tCommon('loading')} />}>
        <ShopCatalog initialData={initialData} initialCategory={initialCategory} />
      </Suspense>
    </div>
  );
}
