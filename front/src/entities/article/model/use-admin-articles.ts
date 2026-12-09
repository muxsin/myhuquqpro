'use client';

import { useQuery } from '@tanstack/react-query';
import { getAdminArticle, getAdminArticles } from '../api/admin-article-api';
import type {
  AdminArticleDetail,
  AdminArticleListResponse,
  AdminArticlesQuery,
} from './admin-schemas';
import { articleKeys } from './query-keys';

export function useAdminArticles(query: AdminArticlesQuery) {
  return useQuery<AdminArticleListResponse>({
    queryKey: articleKeys.adminList(query),
    queryFn: ({ signal }) => getAdminArticles(query, signal),
  });
}

export function useAdminArticle(id: string | undefined) {
  return useQuery<AdminArticleDetail>({
    queryKey: articleKeys.adminDetail(id ?? ''),
    queryFn: ({ signal }) => getAdminArticle(id ?? '', signal),
    enabled: id !== undefined,
  });
}
