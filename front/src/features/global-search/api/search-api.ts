import { httpClient } from '@/shared/api';
import type { AppLocale } from '@/shared/i18n';
import { SearchResponseSchema, type SearchResponse } from '../model/schemas';

export type SearchSiteOptions = {
  signal?: AbortSignal | undefined;
};

export function searchSite(
  q: string,
  locale: AppLocale,
  options?: SearchSiteOptions,
): Promise<SearchResponse> {
  const params = new URLSearchParams({ q, locale });
  return httpClient.get(`/search?${params.toString()}`, {
    schema: SearchResponseSchema,
    signal: options?.signal,
  });
}
