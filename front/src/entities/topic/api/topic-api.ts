import { httpClient, serverFetch } from '@/shared/api';
import type { AppLocale } from '@/shared/i18n';
import { TopicsResponseSchema, type TopicsResponse } from '../model/schemas';

export type GetTopicsOptions = {
  signal?: AbortSignal | undefined;
};

export type GetTopicsServerOptions = {
  locale?: AppLocale | undefined;
  revalidate?: number | false | undefined;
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
    revalidate: options?.revalidate ?? 300,
    tags: ['topics'],
    locale: options?.locale,
    schema: TopicsResponseSchema,
    signal: options?.signal,
  });
}
