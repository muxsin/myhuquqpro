import { createCache } from '../../core/cache/cache.js';
import { CACHE_KEYS, CACHE_TTL } from '../../core/cache/keys.js';
import type { RedisHandle } from '../../core/cache/redis.js';
import { CACHE_OP_TIMEOUT_MS } from '../../core/config/constants.js';
import type { RootDatabase } from '../../core/db/tx.js';
import { AppError } from '../../core/http/app-error.js';
import type { Logger } from '../../core/logger/logger.js';
import {
  findActiveVideos,
  findAllLecturesGroupedByTopic,
  topicExistsById,
} from './media.repository.js';
import { lecturesResponseSchema, videosResponseSchema } from './media.schema.js';
import type {
  LecturesResponse,
  ListLecturesQuery,
  ListVideosQuery,
  VideosResponse,
} from './media.schema.js';

export type MediaServiceDeps = {
  db: RootDatabase;
  redis: RedisHandle | null;
  logger: Logger;
  cacheTimeoutMs?: number;
};

export type InvalidateMediaCacheDeps = {
  redis: RedisHandle | null;
  logger: Logger;
  cacheTimeoutMs?: number;
};

export type MediaService = {
  listVideos: (query: ListVideosQuery) => Promise<VideosResponse>;
  listLectures: (query: ListLecturesQuery) => Promise<LecturesResponse>;
};

export async function invalidateVideosCache({
  redis,
  logger,
  cacheTimeoutMs = CACHE_OP_TIMEOUT_MS,
}: InvalidateMediaCacheDeps): Promise<void> {
  const cache = createCache({ redis, logger, timeoutMs: cacheTimeoutMs });
  await cache.invalidateKey(CACHE_KEYS.videosAll);
}

export async function invalidateLecturesCache({
  redis,
  logger,
  cacheTimeoutMs = CACHE_OP_TIMEOUT_MS,
}: InvalidateMediaCacheDeps): Promise<void> {
  const cache = createCache({ redis, logger, timeoutMs: cacheTimeoutMs });
  await cache.invalidateKey(CACHE_KEYS.lecturesAll);
}

export function createMediaService({
  db,
  redis,
  logger,
  cacheTimeoutMs = CACHE_OP_TIMEOUT_MS,
}: MediaServiceDeps): MediaService {
  const cache = createCache({ redis, logger, timeoutMs: cacheTimeoutMs });

  async function loadAllVideos(): Promise<VideosResponse> {
    return cache.getOrSet({
      key: CACHE_KEYS.videosAll,
      ttlSeconds: CACHE_TTL.content,
      schema: videosResponseSchema,
      fn: async () => {
        const rows = await findActiveVideos(db);
        return {
          items: rows.map((row) => ({
            id: row.id,
            title: row.title,
            topicId: row.topicId,
            topicName: row.topicName,
            youtubeId: row.youtubeId,
            position: row.position,
            createdAt: row.createdAt.toISOString(),
          })),
        };
      },
    });
  }

  async function loadAllLectures(): Promise<LecturesResponse> {
    return cache.getOrSet({
      key: CACHE_KEYS.lecturesAll,
      ttlSeconds: CACHE_TTL.content,
      schema: lecturesResponseSchema,
      fn: async () => ({ items: await findAllLecturesGroupedByTopic(db) }),
    });
  }

  return {
    async listVideos(query: ListVideosQuery): Promise<VideosResponse> {
      if (query.topic !== undefined) {
        const exists = await topicExistsById(db, query.topic);
        if (!exists) {
          throw new AppError('NOT_FOUND', 'Topic not found');
        }
      }

      const all = await loadAllVideos();
      let items =
        query.topic !== undefined
          ? all.items.filter((item) => item.topicId === query.topic)
          : all.items;

      if (query.size !== undefined) {
        items = items.slice(0, query.size);
      }

      return { items };
    },

    async listLectures(query: ListLecturesQuery): Promise<LecturesResponse> {
      const all = await loadAllLectures();
      const items = query.size !== undefined ? all.items.slice(0, query.size) : all.items;
      return { items };
    },
  };
}
