import { createCache } from '../../core/cache/cache.js';
import { CACHE_KEYS, CACHE_TTL, landingCacheKey } from '../../core/cache/keys.js';
import type { RedisHandle } from '../../core/cache/redis.js';
import { CACHE_OP_TIMEOUT_MS } from '../../core/config/constants.js';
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
  const cache = createCache({ redis, logger, timeoutMs: cacheTimeoutMs });
  await Promise.all([
    cache.invalidateKey(landingCacheKey(slug)),
    cache.invalidateKey(CACHE_KEYS.landingList),
  ]);
}

export function createLandingService({
  db,
  redis,
  logger,
  cacheTimeoutMs = CACHE_OP_TIMEOUT_MS,
}: LandingServiceDeps): LandingService {
  const cache = createCache({ redis, logger, timeoutMs: cacheTimeoutMs });

  return {
    async list(): Promise<PublicLandingListResponse> {
      return cache.getOrSet({
        key: CACHE_KEYS.landingList,
        ttlSeconds: CACHE_TTL.landing,
        schema: publicLandingListResponseSchema,
        fn: async () => {
          const rows = await findLandingPages(db);
          const sorted = [...rows].sort(
            (a, b) =>
              LANDING_SLUGS.indexOf(a.slug as LandingSlug) -
              LANDING_SLUGS.indexOf(b.slug as LandingSlug),
          );
          return { items: sorted.map(toLandingPageDto) };
        },
      });
    },

    async getBySlug(slug: string): Promise<PublicLandingResponse> {
      if (!isLandingSlug(slug)) {
        throw new AppError('NOT_FOUND', 'Landing page not found');
      }

      return cache.getOrSet({
        key: landingCacheKey(slug),
        ttlSeconds: CACHE_TTL.landing,
        schema: publicLandingResponseSchema,
        fn: async () => {
          const row = await findLandingPage(db, slug);
          if (!row) {
            throw new AppError('NOT_FOUND', 'Landing page not found');
          }
          return { item: toLandingPageDto(row) };
        },
      });
    },
  };
}
