'use client';

import { useQuery } from '@tanstack/react-query';
import { ApiError } from '@/shared/api';
import type { AppLocale } from '@/shared/i18n';
import { searchSite } from '../api/search-api';
import { SEARCH_QUERY_MAX, SEARCH_QUERY_MIN } from './schemas';

export const searchKeys = {
  all: ['search'] as const,
  query: (locale: AppLocale, q: string) => [...searchKeys.all, locale, q] as const,
};

const SEARCH_STALE_TIME_MS = 60_000;

export function useGlobalSearch(query: string, locale: AppLocale) {
  const trimmed = query.trim();
  const isQueryValid = trimmed.length >= SEARCH_QUERY_MIN && trimmed.length <= SEARCH_QUERY_MAX;

  return useQuery({
    queryKey: searchKeys.query(locale, trimmed),
    queryFn: ({ signal }) => searchSite(trimmed, locale, { signal }),
    enabled: isQueryValid,
    staleTime: SEARCH_STALE_TIME_MS,
    retry: (failureCount, error) => {
      if (error instanceof ApiError && (error.status === 422 || error.status === 429)) {
        return false;
      }
      return failureCount < 1;
    },
  });
}
