import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { captureLogger, LEVEL } from '../../../tests/helpers/capture-logger.js';
import { fakeDb } from '../../../tests/helpers/fake-db.js';
import { FakeRedisClient, fakeRedisHandle } from '../../../tests/helpers/fake-redis.js';
import { buildTestApp } from '../../../tests/helpers/test-app.js';
import { CACHE_KEYS, CACHE_TTL } from '../../core/cache/keys.js';
import type { RootDatabase } from '../../core/db/tx.js';
import { shopResponseSchema } from './shop.schema.js';
import { createShopService, invalidateShopCache } from './shop.service.js';

function makeShopDb(rows: unknown[]) {
  const orderBy = vi.fn().mockResolvedValue(rows);
  const where = vi.fn().mockReturnValue({ orderBy });
  const from = vi.fn().mockReturnValue({ where });
  const select = vi.fn().mockReturnValue({ from });
  return { select } as unknown as RootDatabase;
}

const sampleItem = {
  id: 'sp1',
  category: 'Test bazasi',
  title: { uz: 'Test bazasi', ru: 'База тестов', en: 'Test bank' },
  description: { uz: 'Tavsif', ru: 'Описание', en: 'Description' },
  priceUzs: 49_000,
  position: 1,
};

describe('shop service (unit)', () => {
  it('returns cached shop items on Redis hit without querying Postgres', async () => {
    const client = new FakeRedisClient();
    const cached = { items: [sampleItem] };
    client.values.set(CACHE_KEYS.shopList, JSON.stringify(cached));

    const db = makeShopDb([]);
    const { logger } = captureLogger();
    const service = createShopService({
      db,
      redis: fakeRedisHandle(client, true),
      logger,
    });

    const result = await service.listItems();
    expect(result).toEqual(cached);
    expect((db as unknown as { select: ReturnType<typeof vi.fn> }).select).not.toHaveBeenCalled();
    expect(client.calls).toEqual([`get:${CACHE_KEYS.shopList}`]);
  });

  it('populates Redis cache on miss with 3600s TTL', async () => {
    const db = makeShopDb([sampleItem]);
    const client = new FakeRedisClient();
    const { logger } = captureLogger();
    const service = createShopService({
      db,
      redis: fakeRedisHandle(client, true),
      logger,
    });

    const result = await service.listItems();
    expect(result).toEqual({ items: [sampleItem] });
    expect(client.ttlExArgs.get(CACHE_KEYS.shopList)).toBe(CACHE_TTL.shopList);
    expect(client.values.get(CACHE_KEYS.shopList)).toBe(JSON.stringify({ items: [sampleItem] }));
  });

  it('falls back to Postgres when Redis hangs, fails, or holds corrupt JSON', async () => {
    const db = makeShopDb([sampleItem]);
    const client = new FakeRedisClient();
    client.mode = 'hang';
    const { logger, lines } = captureLogger();
    const service = createShopService({
      db,
      redis: fakeRedisHandle(client, true),
      logger,
      cacheTimeoutMs: 15,
    });

    const first = await service.listItems();
    expect(first).toEqual({ items: [sampleItem] });

    client.mode = 'fail';
    const second = await service.listItems();
    expect(second).toEqual({ items: [sampleItem] });

    client.mode = 'ok';
    client.values.set(CACHE_KEYS.shopList, JSON.stringify({ items: [{ bad: true }] }));
    const third = await service.listItems();
    expect(third).toEqual({ items: [sampleItem] });
    expect(lines.some((l) => l.level === LEVEL.warn)).toBe(true);
  });

  it('invalidates shop cache key and logs warning without throwing when Redis fails or hangs', async () => {
    const client = new FakeRedisClient();
    client.values.set(CACHE_KEYS.shopList, JSON.stringify({ items: [sampleItem] }));
    const { logger, lines } = captureLogger();

    await invalidateShopCache({
      redis: fakeRedisHandle(client, true),
      logger,
    });
    expect(client.values.has(CACHE_KEYS.shopList)).toBe(false);
    expect(client.calls).toEqual([`unlink:${CACHE_KEYS.shopList}`]);

    client.mode = 'fail';
    await expect(
      invalidateShopCache({
        redis: fakeRedisHandle(client, true),
        logger,
      }),
    ).resolves.toBeUndefined();

    client.mode = 'hang';
    await expect(
      invalidateShopCache({
        redis: fakeRedisHandle(client, true),
        logger,
        cacheTimeoutMs: 15,
      }),
    ).resolves.toBeUndefined();

    expect(lines.some((l) => l.level === LEVEL.warn)).toBe(true);
  });
});

describe('GET /api/shop route (unit)', () => {
  it('returns validated shop payload', async () => {
    const client = new FakeRedisClient();
    client.values.set(CACHE_KEYS.shopList, JSON.stringify({ items: [sampleItem] }));
    const { app } = buildTestApp({
      redis: fakeRedisHandle(client, true),
      db: { ...fakeDb(), db: makeShopDb([]) },
    });

    const res = await request(app).get('/api/shop');
    expect(res.status).toBe(200);
    expect(shopResponseSchema.parse(res.body)).toEqual({ items: [sampleItem] });
  });
});
