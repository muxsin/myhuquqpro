import { httpClient, serverFetch } from '@/shared/api';
import {
  LANDING_CACHE_TAG_PREFIX,
  LANDING_REVALIDATE_SECONDS,
  SITEMAP_CACHE_TAG,
  SITEMAP_REVALIDATE_SECONDS,
  type LandingSlug,
} from '@/shared/config';
import type { AppLocale } from '@/shared/i18n';
import {
  LandingListResponseSchema,
  LandingPageResponseSchema,
  type LandingListResponse,
  type LandingPageResponse,
} from '../model/schemas';

export type GetLandingOptions = {
  signal?: AbortSignal | undefined;
};

export type GetLandingServerOptions = {
  locale?: AppLocale | undefined;
  revalidate?: number | false | undefined;
  signal?: AbortSignal | undefined;
};

export type GetLandingPagesServerOptions = {
  locale?: AppLocale | undefined;
  revalidate?: number | false | undefined;
  signal?: AbortSignal | undefined;
};

export function getLandingPage(
  slug: LandingSlug,
  options?: GetLandingOptions,
): Promise<LandingPageResponse> {
  return httpClient.get(`/landing/${encodeURIComponent(slug)}`, {
    schema: LandingPageResponseSchema,
    signal: options?.signal,
  });
}

export function getLandingPageServer(
  slug: LandingSlug,
  options?: GetLandingServerOptions,
): Promise<LandingPageResponse> {
  return serverFetch(`/landing/${encodeURIComponent(slug)}`, {
    revalidate: options?.revalidate ?? LANDING_REVALIDATE_SECONDS,
    tags: [`${LANDING_CACHE_TAG_PREFIX}${slug}`],
    locale: options?.locale,
    schema: LandingPageResponseSchema,
    signal: options?.signal,
  });
}

export function getLandingPagesServer(
  options?: GetLandingPagesServerOptions,
): Promise<LandingListResponse> {
  return serverFetch('/landing', {
    revalidate: options?.revalidate ?? SITEMAP_REVALIDATE_SECONDS,
    tags: [SITEMAP_CACHE_TAG],
    locale: options?.locale,
    schema: LandingListResponseSchema,
    signal: options?.signal,
  });
}
