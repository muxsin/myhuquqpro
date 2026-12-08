import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { seedContent } from '../../../seed/seed-content.js';
import { FakeRedisClient, fakeRedisHandle } from '../../../tests/helpers/fake-redis.js';
import { buildTestApp } from '../../../tests/helpers/test-app.js';
import { useTestDb } from '../../../tests/setup/db.js';
import {
  CONSULTING_CACHE_KEY,
  CONTENT_CACHE_TTL_SECONDS,
  LAWS_CACHE_KEY,
} from '../../core/config/constants.js';
import { consultingResponseSchema, lawsResponseSchema } from './consulting.schema.js';

const t = useTestDb();

describe('GET /api/consulting and /api/laws (postgres)', () => {
  it('returns seeded 4 consulting cases and 40 laws with Redis caching and fallback', async () => {
    await seedContent(t.db);

    const redisClient = new FakeRedisClient();
    const { app } = buildTestApp({
      db: t.handle,
      redis: fakeRedisHandle(redisClient, true),
    });

    const casesRes = await request(app).get('/api/consulting');
    expect(casesRes.status).toBe(200);
    const parsedCases = consultingResponseSchema.parse(casesRes.body);
    expect(parsedCases.cases).toHaveLength(4);
    expect(parsedCases.cases.map((c) => c.position)).toEqual([1, 2, 3, 4]);
    expect(redisClient.ttlExArgs.get(CONSULTING_CACHE_KEY)).toBe(CONTENT_CACHE_TTL_SECONDS);

    const lawsRes = await request(app).get('/api/laws');
    expect(lawsRes.status).toBe(200);
    const parsedLaws = lawsResponseSchema.parse(lawsRes.body);
    expect(parsedLaws.items).toHaveLength(40);
    expect(parsedLaws.items.map((l) => l.position)).toEqual(
      Array.from({ length: 40 }, (_, idx) => idx + 1),
    );
    expect(redisClient.ttlExArgs.get(LAWS_CACHE_KEY)).toBe(CONTENT_CACHE_TTL_SECONDS);

    redisClient.mode = 'fail';
    const casesSlice = await request(app).get('/api/consulting?size=2');
    expect(casesSlice.status).toBe(200);
    expect(consultingResponseSchema.parse(casesSlice.body).cases).toHaveLength(2);

    const lawsSlice = await request(app).get('/api/laws?size=10');
    expect(lawsSlice.status).toBe(200);
    expect(lawsResponseSchema.parse(lawsSlice.body).items).toHaveLength(10);
  });
});
