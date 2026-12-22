'use client';

import { useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Suspense, useState } from 'react';
import { ArticleCard, useArticles, type ArticleListResponse } from '@/entities/article';
import { ArticleCategoryFilter } from '@/features/filter-articles';
import {
  ARTICLE_PAID_SERVICE_PRICE_UZS,
  CONTACTS,
  normalizeArticleCategoryFilter,
  ROUTES,
  type ArticleFilterKey,
} from '@/shared/config';
import { Link } from '@/shared/i18n';
import { formatThinSpace } from '@/shared/lib';
import { Button, EmptyState, ErrorState, Skeleton } from '@/shared/ui';

export type ArticlesViewProps = Readonly<{
  initialData?: ArticleListResponse | undefined;
  initialCategory?: ArticleFilterKey | undefined;
}>;

function ArticlesGridSkeleton({ loadingLabel }: { loadingLabel: string }) {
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

function ArticlesCatalog({ initialData, initialCategory = 'all' }: ArticlesViewProps) {
  const t = useTranslations('articles');
  const tCommon = useTranslations('common');
  const searchParams = useSearchParams();

  const urlCategoryParam = searchParams.get('kategoriya');
  const resolvedUrlFilter =
    urlCategoryParam !== null ? normalizeArticleCategoryFilter(urlCategoryParam) : initialCategory;

  const [activeCategory, setActiveCategory] = useState<ArticleFilterKey>(resolvedUrlFilter);
  const [prevUrlParam, setPrevUrlParam] = useState<string | null>(urlCategoryParam);

  if (urlCategoryParam !== prevUrlParam) {
    setPrevUrlParam(urlCategoryParam);
    setActiveCategory(
      urlCategoryParam !== null ? normalizeArticleCategoryFilter(urlCategoryParam) : 'all',
    );
  }

  const { items, isPending, isError, refetch } = useArticles({ initialData });
  const filteredItems =
    activeCategory === 'all' ? items : items.filter((item) => item.category === activeCategory);

  return (
    <>
      <ArticleCategoryFilter value={activeCategory} onChange={setActiveCategory} />

      {isPending ? (
        <ArticlesGridSkeleton loadingLabel={tCommon('loading')} />
      ) : isError ? (
        <ErrorState
          title={t('loadError')}
          retryLabel={tCommon('retry')}
          onRetry={() => void refetch()}
        />
      ) : filteredItems.length === 0 ? (
        <EmptyState
          title={t('emptyTitle')}
          action={
            <Button asChild variant="outline">
              <Link href={ROUTES.articles} onClick={() => setActiveCategory('all')}>
                {t('showAllCategories')}
              </Link>
            </Button>
          }
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
          {filteredItems.map((article) => (
            <ArticleCard key={article.id} article={article} />
          ))}
        </div>
      )}
    </>
  );
}

export function ArticlesView({ initialData, initialCategory = 'all' }: ArticlesViewProps) {
  const t = useTranslations('articles');
  const tCommon = useTranslations('common');

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <h1 className="text-h2 text-foreground">{t('title')}</h1>
        <p className="text-body-s text-muted-foreground">{t('subtitle')}</p>
        <p className="text-body2-s text-muted-foreground">
          {t('paidServiceLabel', { price: formatThinSpace(ARTICLE_PAID_SERVICE_PRICE_UZS) })}{' '}
          <a
            href={CONTACTS.telegramUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium text-primary underline underline-offset-4 hover:text-primary-hover focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring rounded-sm"
          >
            {t('paidServiceAction')}
          </a>
        </p>
      </div>

      <Suspense fallback={<ArticlesGridSkeleton loadingLabel={tCommon('loading')} />}>
        <ArticlesCatalog initialData={initialData} initialCategory={initialCategory} />
      </Suspense>
    </div>
  );
}
