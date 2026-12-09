'use client';

import { useQuery } from '@tanstack/react-query';
import { articleKeys, previewArticle, type ArticlePreviewResponse } from '@/entities/article';
import { useDebouncedValue } from '@/shared/lib';
import { PREVIEW_DEBOUNCE_MS } from './article-form';

export function useArticlePreview(markdown: string) {
  const debounced = useDebouncedValue(markdown, PREVIEW_DEBOUNCE_MS);
  const enabled = debounced.trim().length > 0;

  const query = useQuery<ArticlePreviewResponse>({
    queryKey: articleKeys.adminPreview(debounced),
    queryFn: ({ signal }) => previewArticle(debounced, signal),
    enabled,
    staleTime: Infinity,
    retry: false,
  });

  return { ...query, enabled, pending: markdown !== debounced };
}
