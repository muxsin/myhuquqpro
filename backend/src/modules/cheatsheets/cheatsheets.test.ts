import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { captureLogger, LEVEL } from '../../../tests/helpers/capture-logger.js';
import { fakeDb } from '../../../tests/helpers/fake-db.js';
import { FakeRedisClient, fakeRedisHandle } from '../../../tests/helpers/fake-redis.js';
import { buildTestApp } from '../../../tests/helpers/test-app.js';
import { CACHE_KEYS, CACHE_TTL } from '../../core/cache/keys.js';
import type { RootDatabase } from '../../core/db/tx.js';
import { cheatsheetResponseSchema } from './cheatsheets.schema.js';
import { createCheatsheetsService, invalidateCheatsheetCache } from './cheatsheets.service.js';

function makeCheatsheetsDb(rows: unknown[]) {
  const orderBy = vi.fn().mockResolvedValue(rows);
  const from = vi.fn().mockReturnValue({ orderBy });
  const select = vi.fn().mockReturnValue({ from });
  return { select } as unknown as RootDatabase;
}

const sampleItem = {
  id: '01950000-0000-7000-8000-000000000101',
  position: 1,
  topic: { uz: 'Konstitutsiya' },
  metric: { uz: '128 modda' },
  rule: { uz: 'Asosiy qonun' },
};

const sampleSecondItem = {
  id: '01950000-0000-7000-8000-000000000102',
  position: 2,
  topic: { uz: 'Mehnat kodeksi' },
  metric: { uz: '40 soat' },
  rule: { uz: 'Haftalik ish vaqti' },
};

describe('cheatsheets service (unit)', () => {
  it('returns cached cheatsheet items on Redis hit without querying Postgres', async () => {
    const client = new FakeRedisClient();
    const cached = { items: [sampleItem, sampleSecondItem] };
    client.values.set(CACHE_KEYS.cheatsheetAll, JSON.stringify(cached));

    const db = makeCheatsheetsDb([]);
    const { logger } = captureLogger();
    const service = createCheatsheetsService({
      db,
      redis: fakeRedisHandle(client, true),
      logger,
    });

    const result = await service.listItems({});
    expect(result).toEqual(cached);
    expect((db as unknown as { select: ReturnType<typeof vi.fn> }).select).not.toHaveBeenCalled();
    expect(client.calls).toEqual([`get:${CACHE_KEYS.cheatsheetAll}`]);
  });

  it('populates Redis cache on miss with 600s TTL', async () => {
    const db = makeCheatsheetsDb([sampleItem]);
    const client = new FakeRedisClient();
    const { logger } = captureLogger();
    const service = createCheatsheetsService({
      db,
      redis: fakeRedisHandle(client, true),
      logger,
    });

    const result = await service.listItems({});
    expect(result).toEqual({ items: [sampleItem] });
    expect(client.ttlExArgs.get(CACHE_KEYS.cheatsheetAll)).toBe(CACHE_TTL.content);
    expect(client.values.get(CACHE_KEYS.cheatsheetAll)).toBe(
      JSON.stringify({ items: [sampleItem] }),
    );
  });

  it('falls back to Postgres when Redis hangs, fails, or holds corrupt JSON', async () => {
    const db = makeCheatsheetsDb([sampleItem]);
    const client = new FakeRedisClient();
    client.mode = 'hang';
    const { logger, lines } = captureLogger();
    const service = createCheatsheetsService({
      db,
      redis: fakeRedisHandle(client, true),
      logger,
      cacheTimeoutMs: 15,
    });

    expect(await service.listItems({})).toEqual({ items: [sampleItem] });

    client.mode = 'fail';
    expect(await service.listItems({})).toEqual({ items: [sampleItem] });

    client.mode = 'ok';
    client.values.set(CACHE_KEYS.cheatsheetAll, JSON.stringify({ items: [{ bad: true }] }));
    expect(await service.listItems({})).toEqual({ items: [sampleItem] });
    expect(lines.some((l) => l.level === LEVEL.warn)).toBe(true);
  });

  it('invalidates cheatsheet cache key without throwing when Redis fails', async () => {
    const client = new FakeRedisClient();
    client.values.set(CACHE_KEYS.cheatsheetAll, JSON.stringify({ items: [sampleItem] }));
    const { logger, lines } = captureLogger();

    await invalidateCheatsheetCache({ redis: fakeRedisHandle(client, true), logger });
    expect(client.values.has(CACHE_KEYS.cheatsheetAll)).toBe(false);

    client.mode = 'fail';
    await expect(
      invalidateCheatsheetCache({ redis: fakeRedisHandle(client, true), logger }),
    ).resolves.toBeUndefined();
    expect(lines.some((l) => l.level === LEVEL.warn)).toBe(true);
  });
});

describe('GET /api/cheatsheet route (unit)', () => {
  it('returns validated payload, slices by size, and returns 422 on invalid query', async () => {
    const client = new FakeRedisClient();
    client.values.set(
      CACHE_KEYS.cheatsheetAll,
      JSON.stringify({ items: [sampleItem, sampleSecondItem] }),
    );
    const { app } = buildTestApp({
      redis: fakeRedisHandle(client, true),
      db: { ...fakeDb(), db: makeCheatsheetsDb([]) },
    });

    const ok = await request(app).get('/api/cheatsheet?size=1');
    expect(ok.status).toBe(200);
    expect(cheatsheetResponseSchema.parse(ok.body)).toEqual({ items: [sampleItem] });

    const tooBig = await request(app).get('/api/cheatsheet?size=51');
    expect(tooBig.status).toBe(422);

    const extraParam = await request(app).get('/api/cheatsheet?foo=bar');
    expect(extraParam.status).toBe(422);
  });
});
