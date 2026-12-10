import { httpClient, serverFetch } from '@/shared/api';
import { LEGAL_ENGLISH_CACHE_TAG, MEDIA_REVALIDATE_SECONDS } from '@/shared/config';
import type { AppLocale } from '@/shared/i18n';
import type { LegalEnglishResponse } from '../model/schemas';

export type GetLegalEnglishOptions = {
  signal?: AbortSignal | undefined;
};

export type GetLegalEnglishServerOptions = {
  locale?: AppLocale | undefined;
  revalidate?: number | false | undefined;
  signal?: AbortSignal | undefined;
};

export async function getLegalEnglish(
  options?: GetLegalEnglishOptions,
): Promise<LegalEnglishResponse> {
  const { LegalEnglishResponseSchema } = await import('../model/schemas');
  return httpClient.get('/legal-english', {
    schema: LegalEnglishResponseSchema,
    signal: options?.signal,
  });
}

export async function getLegalEnglishServer(
  options?: GetLegalEnglishServerOptions,
): Promise<LegalEnglishResponse> {
  const { LegalEnglishResponseSchema } = await import('../model/schemas');
  return serverFetch('/legal-english', {
    revalidate: options?.revalidate ?? MEDIA_REVALIDATE_SECONDS,
    tags: [LEGAL_ENGLISH_CACHE_TAG],
    locale: options?.locale,
    schema: LegalEnglishResponseSchema,
    signal: options?.signal,
  });
}
