import { invalidateCache, readJsonCache, writeJsonCache } from '../../core/cache/json-cache.js';
import type { RedisHandle } from '../../core/cache/redis.js';
import {
  CACHE_OP_TIMEOUT_MS,
  LANDING_CACHE_PREFIX,
  LANDING_CACHE_TTL_SECONDS,
  LANDING_LIST_CACHE_KEY,
} from '../../core/config/constants.js';
import { LANDING_SLUGS } from '../../core/config/site.js';
import type { LandingSlug } from '../../core/config/site.js';
import type { RootDatabase } from '../../core/db/tx.js';
import { AppError } from '../../core/http/app-error.js';
import type { Logger } from '../../core/logger/logger.js';
import {
  landingBlocksSchema,
  landingSlugSchema,
  publicLandingListResponseSchema,
  publicLandingResponseSchema,
} from './landing.schema.js';
import type {
  LandingPageDto,
  PublicLandingListResponse,
  PublicLandingResponse,
} from './landing.schema.js';
import { findLandingPage, findLandingPages } from './site.repository.js';
import type { LandingRow } from './site.repository.js';

export type LandingServiceDeps = {
  db: RootDatabase;
  redis: RedisHandle | null;
  logger: Logger;
  cacheTimeoutMs?: number | undefined;
};

export type InvalidateLandingCacheDeps = {
  redis: RedisHandle | null;
  logger: Logger;
  slug: string;
  cacheTimeoutMs?: number | undefined;
};

export type LandingService = {
  list: () => Promise<PublicLandingListResponse>;
  getBySlug: (slug: string) => Promise<PublicLandingResponse>;
};

function isLandingSlug(slug: string): slug is LandingSlug {
  return (LANDING_SLUGS as readonly string[]).includes(slug);
}

function landingCacheKey(slug: string): string {
  return `${LANDING_CACHE_PREFIX}${slug}`;
}

export function toLandingPageDto(row: LandingRow): LandingPageDto {
  return {
    slug: landingSlugSchema.parse(row.slug),
    title: row.title,
    description: row.description,
    keywords: row.keywords,
    pill: row.pill,
    h1: row.h1,
    lead: row.lead,
    blocks: landingBlocksSchema.parse(row.blocks),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function invalidateLandingCache({
  redis,
  logger,
  slug,
  cacheTimeoutMs = CACHE_OP_TIMEOUT_MS,
}: InvalidateLandingCacheDeps): Promise<void> {
  await Promise.all([
    invalidateCache({
      redis,
      logger,
      key: landingCacheKey(slug),
      timeoutMs: cacheTimeoutMs,
    }),
    invalidateCache({
      redis,
      logger,
      key: LANDING_LIST_CACHE_KEY,
      timeoutMs: cacheTimeoutMs,
    }),
  ]);
}

export function createLandingService({
  db,
  redis,
  logger,
  cacheTimeoutMs = CACHE_OP_TIMEOUT_MS,
}: LandingServiceDeps): LandingService {
  return {
    async list(): Promise<PublicLandingListResponse> {
      const cached = await readJsonCache({
        redis,
        logger,
        key: LANDING_LIST_CACHE_KEY,
        schema: publicLandingListResponseSchema,
        timeoutMs: cacheTimeoutMs,
      });
      if (cached) return cached;

      const rows = await findLandingPages(db);
      const sorted = [...rows].sort(
        (a, b) =>
          LANDING_SLUGS.indexOf(a.slug as LandingSlug) -
          LANDING_SLUGS.indexOf(b.slug as LandingSlug),
      );
      const response: PublicLandingListResponse = {
        items: sorted.map(toLandingPageDto),
      };

      await writeJsonCache({
        redis,
        logger,
        key: LANDING_LIST_CACHE_KEY,
        value: response,
        ttlSeconds: LANDING_CACHE_TTL_SECONDS,
        timeoutMs: cacheTimeoutMs,
      });

      return response;
    },

    async getBySlug(slug: string): Promise<PublicLandingResponse> {
      if (!isLandingSlug(slug)) {
        throw new AppError('NOT_FOUND', 'Landing page not found');
      }

      const key = landingCacheKey(slug);
      const cached = await readJsonCache({
        redis,
        logger,
        key,
        schema: publicLandingResponseSchema,
        timeoutMs: cacheTimeoutMs,
      });
      if (cached) return cached;

      const row = await findLandingPage(db, slug);
      if (!row) {
        throw new AppError('NOT_FOUND', 'Landing page not found');
      }

      const response: PublicLandingResponse = {
        item: toLandingPageDto(row),
      };

      await writeJsonCache({
        redis,
        logger,
        key,
        value: response,
        ttlSeconds: LANDING_CACHE_TTL_SECONDS,
        timeoutMs: cacheTimeoutMs,
      });

      return response;
    },
  };
}
