import { eq } from 'drizzle-orm';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { seedContent } from '../../../seed/seed-content.js';
import { captureLogger } from '../../../tests/helpers/capture-logger.js';
import { FakeRedisClient, fakeRedisHandle } from '../../../tests/helpers/fake-redis.js';
import { buildTestApp } from '../../../tests/helpers/test-app.js';
import { useTestDb } from '../../../tests/setup/db.js';
import { SHOP_CACHE_KEY, SHOP_CACHE_TTL_SECONDS } from '../../core/config/constants.js';
import { shopItems } from '../../core/db/schema/content.js';
import { shopResponseSchema } from './shop.schema.js';
import { invalidateShopCache } from './shop.service.js';

const t = useTestDb();

describe('GET /api/shop (postgres)', () => {
  it('returns empty list when no shop items exist', async () => {
    const { app } = buildTestApp({ db: t.handle });
    const res = await request(app).get('/api/shop');
    expect(res.status).toBe(200);
    expect(shopResponseSchema.parse(res.body)).toEqual({ items: [] });
  });

  it('returns seeded 15 items sp1-sp15 in order with exact prices and category counts, and caches in Redis', async () => {
    await seedContent(t.db);

    const redisClient = new FakeRedisClient();
    const { app } = buildTestApp({
      db: t.handle,
      redis: fakeRedisHandle(redisClient, true),
    });

    const res = await request(app).get('/api/shop');
    expect(res.status).toBe(200);

    const parsed = shopResponseSchema.parse(res.body);
    expect(parsed.items).toHaveLength(15);
    expect(parsed.items.map((item) => item.id)).toEqual(
      Array.from({ length: 15 }, (_, index) => `sp${index + 1}`),
    );

    const byId = new Map(parsed.items.map((item) => [item.id, item]));
    expect(byId.get('sp1')?.priceUzs).toBe(49_000);
    expect(byId.get('sp9')?.priceUzs).toBe(19_000);
    expect(byId.get('sp14')?.priceUzs).toBe(149_000);

    const categoryCounts = new Map<string, number>();
    for (const item of parsed.items) {
      categoryCounts.set(item.category, (categoryCounts.get(item.category) ?? 0) + 1);
    }
    expect(Object.fromEntries(categoryCounts)).toEqual({
      'Test bazasi': 3,
      Kitob: 6,
      Hujjat: 4,
      Xizmat: 1,
      Audio: 1,
    });

    expect(redisClient.ttlExArgs.get(SHOP_CACHE_KEY)).toBe(SHOP_CACHE_TTL_SECONDS);

    redisClient.mode = 'fail';
    const fallbackRes = await request(app).get('/api/shop');
    expect(fallbackRes.status).toBe(200);
    expect(shopResponseSchema.parse(fallbackRes.body)).toEqual(parsed);
  });

  it('excludes inactive items and refreshes after cache invalidation', async () => {
    await t.db.insert(shopItems).values([
      {
        id: 'sp_b',
        category: 'Kitob',
        title: { uz: 'Kitob B' },
        description: { uz: 'Tavsif B' },
        priceUzs: 25_000,
        position: 2,
        isActive: true,
      },
      {
        id: 'sp_a',
        category: 'Kitob',
        title: { uz: 'Kitob A' },
        description: { uz: 'Tavsif A' },
        priceUzs: 15_000,
        position: 1,
        isActive: true,
      },
      {
        id: 'sp_hidden',
        category: 'Audio',
        title: { uz: 'Nofaol' },
        description: { uz: 'Yashirin' },
        priceUzs: 99_000,
        position: 0,
        isActive: false,
      },
    ]);

    const redisClient = new FakeRedisClient();
    const { logger } = captureLogger();
    const { app } = buildTestApp({
      db: t.handle,
      redis: fakeRedisHandle(redisClient, true),
    });

    const first = await request(app).get('/api/shop');
    expect(first.status).toBe(200);
    expect(shopResponseSchema.parse(first.body).items.map((item) => item.id)).toEqual([
      'sp_a',
      'sp_b',
    ]);

    await t.db.update(shopItems).set({ isActive: false }).where(eq(shopItems.id, 'sp_a'));
    await invalidateShopCache({
      redis: fakeRedisHandle(redisClient, true),
      logger,
    });

    const second = await request(app).get('/api/shop');
    expect(second.status).toBe(200);
    expect(shopResponseSchema.parse(second.body).items.map((item) => item.id)).toEqual(['sp_b']);
  });
});
