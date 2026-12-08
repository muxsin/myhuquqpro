import { httpClient, serverFetch } from '@/shared/api';
import { CONSULTING_CACHE_TAG, LAWS_CACHE_TAG, MEDIA_REVALIDATE_SECONDS } from '@/shared/config';
import type { AppLocale } from '@/shared/i18n';
import {
  ConsultingResponseSchema,
  LawsResponseSchema,
  type ConsultingResponse,
  type LawsResponse,
} from '../model/schemas';

export type GetLawsOptions = {
  signal?: AbortSignal | undefined;
};

export type GetLawsServerOptions = {
  locale?: AppLocale | undefined;
  revalidate?: number | false | undefined;
  signal?: AbortSignal | undefined;
};

export type GetConsultingOptions = {
  signal?: AbortSignal | undefined;
};

export type GetConsultingServerOptions = {
  locale?: AppLocale | undefined;
  revalidate?: number | false | undefined;
  signal?: AbortSignal | undefined;
};

export function getLaws(options?: GetLawsOptions): Promise<LawsResponse> {
  return httpClient.get('/laws', {
    schema: LawsResponseSchema,
    signal: options?.signal,
  });
}

export function getLawsServer(options?: GetLawsServerOptions): Promise<LawsResponse> {
  return serverFetch('/laws', {
    revalidate: options?.revalidate ?? MEDIA_REVALIDATE_SECONDS,
    tags: [LAWS_CACHE_TAG],
    locale: options?.locale,
    schema: LawsResponseSchema,
    signal: options?.signal,
  });
}

export function getConsulting(options?: GetConsultingOptions): Promise<ConsultingResponse> {
  return httpClient.get('/consulting', {
    schema: ConsultingResponseSchema,
    signal: options?.signal,
  });
}

export function getConsultingServer(
  options?: GetConsultingServerOptions,
): Promise<ConsultingResponse> {
  return serverFetch('/consulting', {
    revalidate: options?.revalidate ?? MEDIA_REVALIDATE_SECONDS,
    tags: [CONSULTING_CACHE_TAG],
    locale: options?.locale,
    schema: ConsultingResponseSchema,
    signal: options?.signal,
  });
}
