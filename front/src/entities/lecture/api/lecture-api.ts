import { httpClient, serverFetch } from '@/shared/api';
import { LECTURES_CACHE_TAG, MEDIA_REVALIDATE_SECONDS } from '@/shared/config';
import type { AppLocale } from '@/shared/i18n';
import { LecturesResponseSchema, type LecturesResponse } from '../model/schemas';

export type GetLecturesOptions = {
  signal?: AbortSignal | undefined;
};

export type GetLecturesServerOptions = {
  locale?: AppLocale | undefined;
  revalidate?: number | false | undefined;
  signal?: AbortSignal | undefined;
};

export function getLectures(options?: GetLecturesOptions): Promise<LecturesResponse> {
  return httpClient.get('/lectures', {
    schema: LecturesResponseSchema,
    signal: options?.signal,
  });
}

export function getLecturesServer(options?: GetLecturesServerOptions): Promise<LecturesResponse> {
  return serverFetch('/lectures', {
    revalidate: options?.revalidate ?? MEDIA_REVALIDATE_SECONDS,
    tags: [LECTURES_CACHE_TAG],
    locale: options?.locale,
    schema: LecturesResponseSchema,
    signal: options?.signal,
  });
}
