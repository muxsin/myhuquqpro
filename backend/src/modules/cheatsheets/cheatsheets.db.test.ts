import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { seedContent } from '../../../seed/seed-content.js';
import { captureLogger } from '../../../tests/helpers/capture-logger.js';
import { FakeRedisClient, fakeRedisHandle } from '../../../tests/helpers/fake-redis.js';
import { buildTestApp } from '../../../tests/helpers/test-app.js';
import { useTestDb } from '../../../tests/setup/db.js';
import { CACHE_KEYS, CACHE_TTL } from '../../core/cache/keys.js';
import { cheatsheetResponseSchema } from './cheatsheets.schema.js';
import { invalidateCheatsheetCache } from './cheatsheets.service.js';

const t = useTestDb();

describe('GET /api/cheatsheet (postgres)', () => {
  it('returns seeded 12 cheatsheet items ordered by position and caches in Redis', async () => {
    await seedContent(t.db);

    const redisClient = new FakeRedisClient();
    const { logger } = captureLogger();
    const { app } = buildTestApp({
      db: t.handle,
      redis: fakeRedisHandle(redisClient, true),
    });

    const res = await request(app).get('/api/cheatsheet');
    expect(res.status).toBe(200);
    const parsed = cheatsheetResponseSchema.parse(res.body);
    expect(parsed.items).toHaveLength(12);
    expect(parsed.items.map((item) => item.position)).toEqual(
      Array.from({ length: 12 }, (_, idx) => idx + 1),
    );
    expect(redisClient.ttlExArgs.get(CACHE_KEYS.cheatsheetAll)).toBe(CACHE_TTL.content);

    redisClient.mode = 'fail';
    const fallback = await request(app).get('/api/cheatsheet?size=5');
    expect(fallback.status).toBe(200);
    expect(cheatsheetResponseSchema.parse(fallback.body).items).toHaveLength(5);

    redisClient.mode = 'ok';
    await invalidateCheatsheetCache({ redis: fakeRedisHandle(redisClient, true), logger });
    expect(redisClient.values.has(CACHE_KEYS.cheatsheetAll)).toBe(false);
  });
});
