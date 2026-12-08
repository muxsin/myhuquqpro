import { httpClient, serverFetch } from '@/shared/api';
import { MEDIA_REVALIDATE_SECONDS, VIDEOS_CACHE_TAG } from '@/shared/config';
import type { AppLocale } from '@/shared/i18n';
import { VideosResponseSchema, type VideosResponse } from '../model/schemas';

export type GetVideosOptions = {
  topic?: string | undefined;
  signal?: AbortSignal | undefined;
};

export type GetVideosServerOptions = {
  topic?: string | undefined;
  locale?: AppLocale | undefined;
  revalidate?: number | false | undefined;
  signal?: AbortSignal | undefined;
};

function buildVideosPath(topic?: string): string {
  if (!topic) {
    return '/videos';
  }
  const query = new URLSearchParams({ topic });
  return `/videos?${query.toString()}`;
}

export function getVideos(options?: GetVideosOptions): Promise<VideosResponse> {
  return httpClient.get(buildVideosPath(options?.topic), {
    schema: VideosResponseSchema,
    signal: options?.signal,
  });
}

export function getVideosServer(options?: GetVideosServerOptions): Promise<VideosResponse> {
  return serverFetch(buildVideosPath(options?.topic), {
    revalidate: options?.revalidate ?? MEDIA_REVALIDATE_SECONDS,
    tags: [VIDEOS_CACHE_TAG],
    locale: options?.locale,
    schema: VideosResponseSchema,
    signal: options?.signal,
  });
}
