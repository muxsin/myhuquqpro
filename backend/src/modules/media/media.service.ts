import { invalidateCache, readJsonCache, writeJsonCache } from '../../core/cache/json-cache.js';
import type { RedisHandle } from '../../core/cache/redis.js';
import {
  CACHE_OP_TIMEOUT_MS,
  CONTENT_CACHE_TTL_SECONDS,
  LECTURES_ALL_CACHE_KEY,
  VIDEOS_CACHE_KEY,
} from '../../core/config/constants.js';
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
  await invalidateCache({
    redis,
    logger,
    key: VIDEOS_CACHE_KEY,
    timeoutMs: cacheTimeoutMs,
  });
}

export async function invalidateLecturesCache({
  redis,
  logger,
  cacheTimeoutMs = CACHE_OP_TIMEOUT_MS,
}: InvalidateMediaCacheDeps): Promise<void> {
  await invalidateCache({
    redis,
    logger,
    key: LECTURES_ALL_CACHE_KEY,
    timeoutMs: cacheTimeoutMs,
  });
}

export function createMediaService({
  db,
  redis,
  logger,
  cacheTimeoutMs = CACHE_OP_TIMEOUT_MS,
}: MediaServiceDeps): MediaService {
  async function loadAllVideos(): Promise<VideosResponse> {
    const cached = await readJsonCache({
      redis,
      logger,
      key: VIDEOS_CACHE_KEY,
      schema: videosResponseSchema,
      timeoutMs: cacheTimeoutMs,
    });
    if (cached) return cached;

    const rows = await findActiveVideos(db);
    const response: VideosResponse = {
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

    await writeJsonCache({
      redis,
      logger,
      key: VIDEOS_CACHE_KEY,
      value: response,
      ttlSeconds: CONTENT_CACHE_TTL_SECONDS,
      timeoutMs: cacheTimeoutMs,
    });

    return response;
  }

  async function loadAllLectures(): Promise<LecturesResponse> {
    const cached = await readJsonCache({
      redis,
      logger,
      key: LECTURES_ALL_CACHE_KEY,
      schema: lecturesResponseSchema,
      timeoutMs: cacheTimeoutMs,
    });
    if (cached) return cached;

    const groups = await findAllLecturesGroupedByTopic(db);
    const response: LecturesResponse = { items: groups };

    await writeJsonCache({
      redis,
      logger,
      key: LECTURES_ALL_CACHE_KEY,
      value: response,
      ttlSeconds: CONTENT_CACHE_TTL_SECONDS,
      timeoutMs: cacheTimeoutMs,
    });

    return response;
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
