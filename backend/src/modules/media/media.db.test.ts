import { eq } from 'drizzle-orm';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { seedContent } from '../../../seed/seed-content.js';
import { captureLogger } from '../../../tests/helpers/capture-logger.js';
import { FakeRedisClient, fakeRedisHandle } from '../../../tests/helpers/fake-redis.js';
import { buildTestApp } from '../../../tests/helpers/test-app.js';
import { useTestDb } from '../../../tests/setup/db.js';
import {
  CONTENT_CACHE_TTL_SECONDS,
  LECTURES_ALL_CACHE_KEY,
  VIDEOS_CACHE_KEY,
} from '../../core/config/constants.js';
import { videos } from '../../core/db/schema/content.js';
import { lecturesResponseSchema, videosResponseSchema } from './media.schema.js';
import { invalidateVideosCache } from './media.service.js';

const t = useTestDb();

describe('GET /api/videos and /api/lectures (postgres)', () => {
  it('returns 0 seeded videos and 12x6 seeded lectures with Redis caching', async () => {
    await seedContent(t.db);

    const redisClient = new FakeRedisClient();
    const { app } = buildTestApp({
      db: t.handle,
      redis: fakeRedisHandle(redisClient, true),
    });

    const videosRes = await request(app).get('/api/videos');
    expect(videosRes.status).toBe(200);
    expect(videosResponseSchema.parse(videosRes.body)).toEqual({ items: [] });
    expect(redisClient.ttlExArgs.get(VIDEOS_CACHE_KEY)).toBe(CONTENT_CACHE_TTL_SECONDS);

    const lecturesRes = await request(app).get('/api/lectures');
    expect(lecturesRes.status).toBe(200);
    const parsedLectures = lecturesResponseSchema.parse(lecturesRes.body);
    expect(parsedLectures.items).toHaveLength(12);
    for (const group of parsedLectures.items) {
      expect(group.paragraphs).toHaveLength(6);
      expect(group.paragraphs.map((p) => p.position)).toEqual([1, 2, 3, 4, 5, 6]);
    }
    expect(redisClient.ttlExArgs.get(LECTURES_ALL_CACHE_KEY)).toBe(CONTENT_CACHE_TTL_SECONDS);

    redisClient.mode = 'fail';
    const fallbackLectures = await request(app).get('/api/lectures?size=5');
    expect(fallbackLectures.status).toBe(200);
    expect(lecturesResponseSchema.parse(fallbackLectures.body).items).toHaveLength(5);
  });

  it('orders videos, excludes soft-deleted, filters by topic, returns 404 on unknown topic, and invalidates cache', async () => {
    await seedContent(t.db);

    const older = new Date('2026-01-01T10:00:00.000Z');
    const newer = new Date('2026-01-02T10:00:00.000Z');
    await t.db.insert(videos).values([
      {
        title: { uz: 'Ikkinchi (eski)' },
        topicId: 'konstitutsiya',
        youtubeId: 'dQw4w9WgXcQ',
        position: 1,
        createdAt: older,
      },
      {
        title: { uz: 'Birinchi (yangi)' },
        topicId: 'konstitutsiya',
        youtubeId: 'aB_9-0zZ_1Q',
        position: 1,
        createdAt: newer,
      },
      {
        title: { uz: 'Uchinchi' },
        topicId: 'jinoyat',
        youtubeId: 'zZ_1-0aB_9Q',
        position: 2,
        createdAt: newer,
      },
      {
        title: { uz: 'Ochirilib ketgan' },
        topicId: 'konstitutsiya',
        youtubeId: 'deleted1234',
        position: 0,
        createdAt: newer,
        deletedAt: newer,
      },
    ]);

    const redisClient = new FakeRedisClient();
    const { logger } = captureLogger();
    const { app } = buildTestApp({
      db: t.handle,
      redis: fakeRedisHandle(redisClient, true),
    });

    const allRes = await request(app).get('/api/videos');
    expect(allRes.status).toBe(200);
    const allParsed = videosResponseSchema.parse(allRes.body);
    expect(allParsed.items.map((v) => v.youtubeId)).toEqual([
      'aB_9-0zZ_1Q',
      'dQw4w9WgXcQ',
      'zZ_1-0aB_9Q',
    ]);
    expect(allParsed.items[0]?.topicName?.uz).toBeTruthy();

    const filtered = await request(app).get('/api/videos?topic=konstitutsiya&size=1');
    expect(filtered.status).toBe(200);
    expect(videosResponseSchema.parse(filtered.body).items.map((v) => v.youtubeId)).toEqual([
      'aB_9-0zZ_1Q',
    ]);

    const unknownTopic = await request(app).get('/api/videos?topic=unknown_topic');
    expect(unknownTopic.status).toBe(404);

    await t.db
      .update(videos)
      .set({ deletedAt: new Date() })
      .where(eq(videos.youtubeId, 'aB_9-0zZ_1Q'));
    await invalidateVideosCache({ redis: fakeRedisHandle(redisClient, true), logger });

    const afterDelete = await request(app).get('/api/videos?topic=konstitutsiya');
    expect(afterDelete.status).toBe(200);
    expect(videosResponseSchema.parse(afterDelete.body).items.map((v) => v.youtubeId)).toEqual([
      'dQw4w9WgXcQ',
    ]);
  });
});
