import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { seedContent } from '../../../seed/seed-content.js';
import { FakeRedisClient, fakeRedisHandle } from '../../../tests/helpers/fake-redis.js';
import { buildTestApp } from '../../../tests/helpers/test-app.js';
import { useTestDb } from '../../../tests/setup/db.js';
import { CONTENT_CACHE_TTL_SECONDS, LEGAL_ENGLISH_CACHE_KEY } from '../../core/config/constants.js';
import { legalEnglishResponseSchema } from './legal-english.schema.js';

const t = useTestDb();

describe('GET /api/legal-english (postgres)', () => {
  it('returns seeded 50 terms and 6 collocations, slices terms by size, and caches in Redis', async () => {
    await seedContent(t.db);

    const redisClient = new FakeRedisClient();
    const { app } = buildTestApp({
      db: t.handle,
      redis: fakeRedisHandle(redisClient, true),
    });

    const res = await request(app).get('/api/legal-english');
    expect(res.status).toBe(200);
    const parsed = legalEnglishResponseSchema.parse(res.body);
    expect(parsed.terms).toHaveLength(50);
    expect(parsed.collocations).toHaveLength(6);
    expect(parsed.terms.map((term) => term.position)).toEqual(
      Array.from({ length: 50 }, (_, idx) => idx + 1),
    );
    expect(parsed.collocations.map((c) => c.position)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(redisClient.ttlExArgs.get(LEGAL_ENGLISH_CACHE_KEY)).toBe(CONTENT_CACHE_TTL_SECONDS);

    redisClient.mode = 'fail';
    const sliced = await request(app).get('/api/legal-english?size=10');
    expect(sliced.status).toBe(200);
    const parsedSlice = legalEnglishResponseSchema.parse(sliced.body);
    expect(parsedSlice.terms).toHaveLength(10);
    expect(parsedSlice.collocations).toHaveLength(6);
  });
});
