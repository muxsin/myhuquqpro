import type { ArticleCategoryKey } from '@/shared/config';

export type ArticleListQueryParams = Readonly<{
  category?: ArticleCategoryKey | undefined;
  page?: number | undefined;
  size?: number | undefined;
  locale?: string | undefined;
}>;

export const articleKeys = {
  all: ['articles'] as const,
  lists: () => [...articleKeys.all, 'list'] as const,
  list: (params?: ArticleListQueryParams) => [...articleKeys.lists(), params ?? {}] as const,
  details: () => [...articleKeys.all, 'detail'] as const,
  detail: (slug: string, locale?: string) =>
    [...articleKeys.details(), slug, locale ?? 'uz'] as const,
};
