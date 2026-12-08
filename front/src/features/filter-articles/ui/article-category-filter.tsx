'use client';

import { useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import {
  ARTICLE_FILTER_CHIPS,
  normalizeArticleCategoryFilter,
  ROUTES,
  type ArticleFilterKey,
} from '@/shared/config';
import { useRouter } from '@/shared/i18n';
import { cn } from '@/shared/lib';
import { Button } from '@/shared/ui';

export type ArticleCategoryFilterProps = Readonly<{
  value?: ArticleFilterKey | undefined;
  onChange?: ((category: ArticleFilterKey) => void) | undefined;
  className?: string | undefined;
}>;

export function ArticleCategoryFilter({ value, onChange, className }: ArticleCategoryFilterProps) {
  const t = useTranslations('articles');
  const router = useRouter();
  const searchParams = useSearchParams();

  const urlCategory = normalizeArticleCategoryFilter(searchParams.get('kategoriya'));
  const activeCategory = value ?? urlCategory;

  const handleSelect = (nextCategory: ArticleFilterKey) => {
    const nextParams = new URLSearchParams(searchParams.toString());
    if (nextCategory === 'all') {
      nextParams.delete('kategoriya');
    } else {
      nextParams.set('kategoriya', nextCategory);
    }
    const queryString = nextParams.toString();
    const nextHref = queryString ? `${ROUTES.articles}?${queryString}` : ROUTES.articles;
    router.replace(nextHref, { scroll: false });
    onChange?.(nextCategory);
  };

  return (
    <div
      role="group"
      aria-label={t('filterLabel')}
      className={cn('flex flex-wrap items-center gap-2', className)}
    >
      {ARTICLE_FILTER_CHIPS.map((chip) => {
        const isActive = activeCategory === chip.key;
        return (
          <Button
            key={chip.key}
            type="button"
            variant={isActive ? 'soft' : 'outline'}
            size="sm"
            aria-pressed={isActive}
            className="rounded-pill"
            onClick={() => handleSelect(chip.key)}
          >
            {t(chip.labelKey)}
          </Button>
        );
      })}
    </div>
  );
}
