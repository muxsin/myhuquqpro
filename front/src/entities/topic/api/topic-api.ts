import { httpClient, serverFetch } from '@/shared/api';
import { TOPICS_CACHE_TAG, TOPICS_REVALIDATE_SECONDS } from '@/shared/config';
import type { AppLocale } from '@/shared/i18n';
import { TopicsResponseSchema, type TopicsResponse } from '../model/schemas';

export type GetTopicsOptions = {
  signal?: AbortSignal | undefined;
};

export type GetTopicsServerOptions = {
  locale?: AppLocale | undefined;
  revalidate?: number | false | undefined;
  tags?: readonly string[] | undefined;
  signal?: AbortSignal | undefined;
};

export function getTopics(options?: GetTopicsOptions): Promise<TopicsResponse> {
  return httpClient.get('/topics', {
    schema: TopicsResponseSchema,
    signal: options?.signal,
  });
}

export function getTopicsServer(options?: GetTopicsServerOptions): Promise<TopicsResponse> {
  return serverFetch('/topics', {
    revalidate: options?.revalidate ?? TOPICS_REVALIDATE_SECONDS,
    tags: options?.tags ? [...options.tags] : [TOPICS_CACHE_TAG],
    locale: options?.locale,
    schema: TopicsResponseSchema,
    signal: options?.signal,
  });
}
