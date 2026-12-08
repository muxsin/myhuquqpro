'use client';

import { useTranslations } from 'next-intl';
import { ARTICLE_CATEGORIES } from '@/shared/config';
import { Badge, type BadgeProps } from '@/shared/ui';
import { isArticleCategoryKey } from '../lib/category-icons';

export type CategoryBadgeProps = Readonly<{
  category: string;
  size?: BadgeProps['size'];
  className?: string | undefined;
}>;

export function CategoryBadge({ category, size = 'default', className }: CategoryBadgeProps) {
  const t = useTranslations('articles');
  const label = isArticleCategoryKey(category)
    ? t(ARTICLE_CATEGORIES[category].labelKey)
    : category;

  return (
    <Badge variant="info" size={size} className={className}>
      {label}
    </Badge>
  );
}
