import type { ArticleCategoryKey } from '@/shared/config';
import type { AdminArticlesQuery } from './admin-schemas';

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
  admin: () => [...articleKeys.all, 'admin'] as const,
  adminList: (query: AdminArticlesQuery) => [...articleKeys.admin(), 'list', query] as const,
  adminDetail: (id: string) => [...articleKeys.admin(), 'detail', id] as const,
  adminPreview: (markdown: string) => [...articleKeys.admin(), 'preview', markdown] as const,
};
