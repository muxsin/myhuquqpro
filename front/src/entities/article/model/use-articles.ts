'use client';

import { useQuery } from '@tanstack/react-query';
import { useLocale } from 'next-intl';
import type { ArticleCategoryKey } from '@/shared/config';
import type { AppLocale } from '@/shared/i18n';
import { getArticles } from '../api/article-api';
import { articleKeys } from './query-keys';
import type { ArticleListResponse } from './schemas';

export type UseArticlesOptions = {
  category?: ArticleCategoryKey | undefined;
  page?: number | undefined;
  size?: number | undefined;
  initialData?: ArticleListResponse | undefined;
};

export function useArticles(options?: UseArticlesOptions) {
  const locale = useLocale() as AppLocale;
  const category = options?.category;
  const page = options?.page;
  const size = options?.size;

  const query = useQuery<ArticleListResponse>({
    queryKey: articleKeys.list({ category, page, size, locale }),
    queryFn: ({ signal }) => getArticles({ category, page, size, locale, signal }),
    ...(options?.initialData !== undefined ? { initialData: options.initialData } : {}),
  });

  return {
    ...query,
    items: query.data?.items ?? [],
    total: query.data?.total ?? 0,
  };
}
