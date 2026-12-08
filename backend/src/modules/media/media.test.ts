import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { captureLogger, LEVEL } from '../../../tests/helpers/capture-logger.js';
import { fakeDb } from '../../../tests/helpers/fake-db.js';
import { FakeRedisClient, fakeRedisHandle } from '../../../tests/helpers/fake-redis.js';
import { buildTestApp } from '../../../tests/helpers/test-app.js';
import {
  CONTENT_CACHE_TTL_SECONDS,
  LECTURES_ALL_CACHE_KEY,
  VIDEOS_CACHE_KEY,
} from '../../core/config/constants.js';
import { videos } from '../../core/db/schema/content.js';
import type { RootDatabase } from '../../core/db/tx.js';
import { lecturesResponseSchema, videosResponseSchema } from './media.schema.js';
import {
  createMediaService,
  invalidateLecturesCache,
  invalidateVideosCache,
} from './media.service.js';

function makeMediaDb(options: {
  videoRows?: unknown[];
  topicExists?: boolean;
  lectureRows?: unknown[];
}) {
  const select = vi.fn().mockImplementation(() => ({
    from: vi.fn().mockImplementation((table: unknown) => {
      if (table === videos) {
        const orderBy = vi.fn().mockResolvedValue(options.videoRows ?? []);
        const where = vi.fn().mockReturnValue({ orderBy });
        const leftJoin = vi.fn().mockReturnValue({ where });
        return { leftJoin };
      }

      const limit = vi.fn().mockResolvedValue(options.topicExists ? [{ id: 'konstitutsiya' }] : []);
      const where = vi.fn().mockReturnValue({ limit });
      const orderBy = vi.fn().mockResolvedValue(options.lectureRows ?? []);
      const leftJoin = vi.fn().mockReturnValue({ orderBy });
      return { where, leftJoin };
    }),
  }));

  return { select } as unknown as RootDatabase;
}

const sampleVideoRow = {
  id: '01950000-0000-7000-8000-000000000001',
  title: { uz: 'Konstitutsiya darsi', ru: 'Урок Конституции', en: 'Constitution lesson' },
  topicId: 'konstitutsiya',
  topicName: { uz: 'Konstitutsiya', ru: 'Конституция', en: 'Constitution' },
  youtubeId: 'dQw4w9WgXcQ',
  position: 1,
  createdAt: new Date('2026-01-15T10:00:00.000Z'),
};

const sampleVideoDto = {
  ...sampleVideoRow,
  createdAt: '2026-01-15T10:00:00.000Z',
};

const sampleSecondVideoDto = {
  id: '01950000-0000-7000-8000-000000000002',
  title: { uz: 'Jinoyat huquqi darsi' },
  topicId: 'jinoyat',
  topicName: { uz: 'Jinoyat huquqi' },
  youtubeId: 'aB_9-0zZ_1Q',
  position: 2,
  createdAt: '2026-01-14T10:00:00.000Z',
};

const sampleLectureJoinRows = [
  {
    topicId: 'konstitutsiya',
    topicName: { uz: 'Konstitutsiya' },
    sort: 1,
    lectureId: '01950000-0000-7000-8000-000000000011',
    position: 1,
    heading: { uz: '1-bob' },
    body: { uz: 'Matn 1' },
  },
  {
    topicId: 'konstitutsiya',
    topicName: { uz: 'Konstitutsiya' },
    sort: 1,
    lectureId: '01950000-0000-7000-8000-000000000012',
    position: 2,
    heading: { uz: '2-bob' },
    body: { uz: 'Matn 2' },
  },
  {
    topicId: 'fuqarolik',
    topicName: { uz: 'Fuqarolik' },
    sort: 2,
    lectureId: null,
    position: null,
    heading: null,
    body: null,
  },
];

const expectedLecturesDto = {
  items: [
    {
      topicId: 'konstitutsiya',
      topicName: { uz: 'Konstitutsiya' },
      sort: 1,
      paragraphs: [
        { position: 1, heading: { uz: '1-bob' }, body: { uz: 'Matn 1' } },
        { position: 2, heading: { uz: '2-bob' }, body: { uz: 'Matn 2' } },
      ],
    },
    {
      topicId: 'fuqarolik',
      topicName: { uz: 'Fuqarolik' },
      sort: 2,
      paragraphs: [],
    },
  ],
};

describe('media service (unit)', () => {
  it('returns cached videos on Redis hit without querying Postgres for videos', async () => {
    const client = new FakeRedisClient();
    const cached = { items: [sampleVideoDto, sampleSecondVideoDto] };
    client.values.set(VIDEOS_CACHE_KEY, JSON.stringify(cached));

    const db = makeMediaDb({ topicExists: true });
    const { logger } = captureLogger();
    const service = createMediaService({
      db,
      redis: fakeRedisHandle(client, true),
      logger,
    });

    const result = await service.listVideos({});
    expect(result).toEqual(cached);
    expect((db as unknown as { select: ReturnType<typeof vi.fn> }).select).not.toHaveBeenCalled();
    expect(client.calls).toEqual([`get:${VIDEOS_CACHE_KEY}`]);
  });

  it('populates videos Redis cache on miss with 600s TTL', async () => {
    const db = makeMediaDb({ videoRows: [sampleVideoRow] });
    const client = new FakeRedisClient();
    const { logger } = captureLogger();
    const service = createMediaService({
      db,
      redis: fakeRedisHandle(client, true),
      logger,
    });

    const result = await service.listVideos({});
    expect(result).toEqual({ items: [sampleVideoDto] });
    expect(client.ttlExArgs.get(VIDEOS_CACHE_KEY)).toBe(CONTENT_CACHE_TTL_SECONDS);
    expect(client.values.get(VIDEOS_CACHE_KEY)).toBe(JSON.stringify({ items: [sampleVideoDto] }));
  });

  it('falls back to Postgres when Redis hangs, fails, or holds corrupt JSON for videos', async () => {
    const db = makeMediaDb({ videoRows: [sampleVideoRow] });
    const client = new FakeRedisClient();
    client.mode = 'hang';
    const { logger, lines } = captureLogger();
    const service = createMediaService({
      db,
      redis: fakeRedisHandle(client, true),
      logger,
      cacheTimeoutMs: 15,
    });

    expect(await service.listVideos({})).toEqual({ items: [sampleVideoDto] });

    client.mode = 'fail';
    expect(await service.listVideos({})).toEqual({ items: [sampleVideoDto] });

    client.mode = 'ok';
    client.values.set(VIDEOS_CACHE_KEY, JSON.stringify({ items: [{ bad: true }] }));
    expect(await service.listVideos({})).toEqual({ items: [sampleVideoDto] });
    expect(lines.some((l) => l.level === LEVEL.warn)).toBe(true);
  });

  it('rejects cached video payloads with invalid youtubeId and falls back to Postgres', async () => {
    const invalidCached = { items: [{ ...sampleVideoDto, youtubeId: 'invalid!id' }] };
    expect(videosResponseSchema.safeParse(invalidCached).success).toBe(false);

    const db = makeMediaDb({ videoRows: [sampleVideoRow] });
    const client = new FakeRedisClient();
    client.values.set(VIDEOS_CACHE_KEY, JSON.stringify(invalidCached));
    const { logger, lines } = captureLogger();
    const service = createMediaService({
      db,
      redis: fakeRedisHandle(client, true),
      logger,
    });

    expect(await service.listVideos({})).toEqual({ items: [sampleVideoDto] });
    expect((db as unknown as { select: ReturnType<typeof vi.fn> }).select).toHaveBeenCalledTimes(1);
    expect(lines.some((l) => l.level === LEVEL.warn)).toBe(true);
  });

  it('returns cached lectures on hit, populates on miss with 600s TTL, and falls back on Redis errors', async () => {
    const client = new FakeRedisClient();
    const db = makeMediaDb({ lectureRows: sampleLectureJoinRows });
    const { logger } = captureLogger();
    const service = createMediaService({
      db,
      redis: fakeRedisHandle(client, true),
      logger,
      cacheTimeoutMs: 15,
    });

    const miss = await service.listLectures({});
    expect(miss).toEqual(expectedLecturesDto);
    expect(client.ttlExArgs.get(LECTURES_ALL_CACHE_KEY)).toBe(CONTENT_CACHE_TTL_SECONDS);

    const hitDb = makeMediaDb({ lectureRows: [] });
    const hitService = createMediaService({
      db: hitDb,
      redis: fakeRedisHandle(client, true),
      logger,
    });
    expect(await hitService.listLectures({})).toEqual(expectedLecturesDto);
    expect(
      (hitDb as unknown as { select: ReturnType<typeof vi.fn> }).select,
    ).not.toHaveBeenCalled();

    client.mode = 'fail';
    expect(await service.listLectures({ size: 1 })).toEqual({
      items: [expectedLecturesDto.items[0]],
    });
  });

  it('invalidates video and lecture cache keys without throwing on Redis failure', async () => {
    const client = new FakeRedisClient();
    client.values.set(VIDEOS_CACHE_KEY, JSON.stringify({ items: [sampleVideoDto] }));
    client.values.set(LECTURES_ALL_CACHE_KEY, JSON.stringify(expectedLecturesDto));
    const { logger, lines } = captureLogger();

    await invalidateVideosCache({ redis: fakeRedisHandle(client, true), logger });
    await invalidateLecturesCache({ redis: fakeRedisHandle(client, true), logger });
    expect(client.values.has(VIDEOS_CACHE_KEY)).toBe(false);
    expect(client.values.has(LECTURES_ALL_CACHE_KEY)).toBe(false);

    client.mode = 'fail';
    await expect(
      invalidateVideosCache({ redis: fakeRedisHandle(client, true), logger }),
    ).resolves.toBeUndefined();
    await expect(
      invalidateLecturesCache({ redis: fakeRedisHandle(client, true), logger }),
    ).resolves.toBeUndefined();
    expect(lines.some((l) => l.level === LEVEL.warn)).toBe(true);
  });
});

describe('GET /api/videos and /api/lectures routes (unit)', () => {
  it('filters cached videos by topic and slices by size without varying the cache key', async () => {
    const client = new FakeRedisClient();
    client.values.set(
      VIDEOS_CACHE_KEY,
      JSON.stringify({ items: [sampleVideoDto, sampleSecondVideoDto] }),
    );
    const { app } = buildTestApp({
      redis: fakeRedisHandle(client, true),
      db: { ...fakeDb(), db: makeMediaDb({ topicExists: true }) },
    });

    const res = await request(app).get('/api/videos?topic=konstitutsiya&size=1');
    expect(res.status).toBe(200);
    expect(videosResponseSchema.parse(res.body)).toEqual({ items: [sampleVideoDto] });
    expect(client.calls.filter((call) => !call.startsWith('eval:'))).toEqual([
      `get:${VIDEOS_CACHE_KEY}`,
    ]);
  });

  it('returns 404 when topic filter does not exist', async () => {
    const { app } = buildTestApp({
      db: { ...fakeDb(), db: makeMediaDb({ topicExists: false }) },
    });

    const res = await request(app).get('/api/videos?topic=unknown_topic');
    expect(res.status).toBe(404);
  });

  it('returns 422 on invalid videos query params', async () => {
    const { app } = buildTestApp({
      db: { ...fakeDb(), db: makeMediaDb({}) },
    });

    const badTopic = await request(app).get('/api/videos?topic=Bad-Topic!');
    expect(badTopic.status).toBe(422);

    const tooBig = await request(app).get('/api/videos?size=51');
    expect(tooBig.status).toBe(422);

    const zeroSize = await request(app).get('/api/videos?size=0');
    expect(zeroSize.status).toBe(422);

    const extraParam = await request(app).get('/api/videos?unknown=1');
    expect(extraParam.status).toBe(422);
  });

  it('returns lectures and rejects invalid query params with 422', async () => {
    const client = new FakeRedisClient();
    client.values.set(LECTURES_ALL_CACHE_KEY, JSON.stringify(expectedLecturesDto));
    const { app } = buildTestApp({
      redis: fakeRedisHandle(client, true),
      db: { ...fakeDb(), db: makeMediaDb({}) },
    });

    const ok = await request(app).get('/api/lectures?size=1');
    expect(ok.status).toBe(200);
    expect(lecturesResponseSchema.parse(ok.body)).toEqual({
      items: [expectedLecturesDto.items[0]],
    });

    const tooBig = await request(app).get('/api/lectures?size=51');
    expect(tooBig.status).toBe(422);

    const extraParam = await request(app).get('/api/lectures?topic=konstitutsiya');
    expect(extraParam.status).toBe(422);
  });
});
