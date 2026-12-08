import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { captureLogger, LEVEL } from '../../../tests/helpers/capture-logger.js';
import { fakeDb } from '../../../tests/helpers/fake-db.js';
import { FakeRedisClient, fakeRedisHandle } from '../../../tests/helpers/fake-redis.js';
import { buildTestApp } from '../../../tests/helpers/test-app.js';
import {
  CONSULTING_CACHE_KEY,
  CONTENT_CACHE_TTL_SECONDS,
  LAWS_CACHE_KEY,
} from '../../core/config/constants.js';
import { consultingCases } from '../../core/db/schema/content.js';
import type { RootDatabase } from '../../core/db/tx.js';
import { consultingResponseSchema, lawsResponseSchema } from './consulting.schema.js';
import {
  createConsultingService,
  invalidateConsultingCache,
  invalidateLawsCache,
} from './consulting.service.js';

function makeConsultingDb(options: { caseRows?: unknown[]; lawRows?: unknown[] }) {
  const select = vi.fn().mockImplementation(() => ({
    from: vi.fn().mockImplementation((table: unknown) => {
      const rows = table === consultingCases ? (options.caseRows ?? []) : (options.lawRows ?? []);
      return { orderBy: vi.fn().mockResolvedValue(rows) };
    }),
  }));
  return { select } as unknown as RootDatabase;
}

const sampleCase = {
  id: '01950000-0000-7000-8000-000000000201',
  position: 1,
  badge: { uz: 'Mehnat' },
  title: { uz: 'Ishdan boʻshatish' },
  solution: { uz: 'Yechim' },
};

const sampleSecondCase = {
  id: '01950000-0000-7000-8000-000000000202',
  position: 2,
  badge: { uz: 'Oila' },
  title: { uz: 'Aliment' },
  solution: { uz: 'Yechim 2' },
};

const sampleLaw = {
  id: '01950000-0000-7000-8000-000000000301',
  position: 1,
  number: 'OʻRQ-1',
  title: { uz: 'Konstitutsiya' },
  url: 'https://lex.uz/docs/6445145',
};

const sampleSecondLaw = {
  id: '01950000-0000-7000-8000-000000000302',
  position: 2,
  number: 'OʻRQ-2',
  title: { uz: 'Mehnat kodeksi' },
  url: 'https://lex.uz/docs/6257288',
};

describe('consulting service (unit)', () => {
  it('returns cached consulting cases and laws on Redis hit without querying Postgres', async () => {
    const client = new FakeRedisClient();
    client.values.set(CONSULTING_CACHE_KEY, JSON.stringify({ cases: [sampleCase] }));
    client.values.set(LAWS_CACHE_KEY, JSON.stringify({ items: [sampleLaw] }));

    const db = makeConsultingDb({});
    const { logger } = captureLogger();
    const service = createConsultingService({
      db,
      redis: fakeRedisHandle(client, true),
      logger,
    });

    expect(await service.listCases({})).toEqual({ cases: [sampleCase] });
    expect(await service.listLaws({})).toEqual({ items: [sampleLaw] });
    expect((db as unknown as { select: ReturnType<typeof vi.fn> }).select).not.toHaveBeenCalled();
    expect(client.calls).toEqual([`get:${CONSULTING_CACHE_KEY}`, `get:${LAWS_CACHE_KEY}`]);
  });

  it('populates Redis cache on miss with 600s TTL and falls back on Redis failure/hang/corrupt JSON', async () => {
    const db = makeConsultingDb({ caseRows: [sampleCase], lawRows: [sampleLaw] });
    const client = new FakeRedisClient();
    const { logger, lines } = captureLogger();
    const service = createConsultingService({
      db,
      redis: fakeRedisHandle(client, true),
      logger,
      cacheTimeoutMs: 15,
    });

    expect(await service.listCases({})).toEqual({ cases: [sampleCase] });
    expect(await service.listLaws({})).toEqual({ items: [sampleLaw] });
    expect(client.ttlExArgs.get(CONSULTING_CACHE_KEY)).toBe(CONTENT_CACHE_TTL_SECONDS);
    expect(client.ttlExArgs.get(LAWS_CACHE_KEY)).toBe(CONTENT_CACHE_TTL_SECONDS);

    client.mode = 'hang';
    expect(await service.listCases({})).toEqual({ cases: [sampleCase] });

    client.mode = 'fail';
    expect(await service.listLaws({})).toEqual({ items: [sampleLaw] });

    client.mode = 'ok';
    client.values.set(CONSULTING_CACHE_KEY, JSON.stringify({ cases: [{ bad: true }] }));
    expect(await service.listCases({})).toEqual({ cases: [sampleCase] });
    expect(lines.some((l) => l.level === LEVEL.warn)).toBe(true);
  });

  it('invalidates consulting and laws caches without throwing on Redis failure', async () => {
    const client = new FakeRedisClient();
    client.values.set(CONSULTING_CACHE_KEY, JSON.stringify({ cases: [sampleCase] }));
    client.values.set(LAWS_CACHE_KEY, JSON.stringify({ items: [sampleLaw] }));
    const { logger, lines } = captureLogger();

    await invalidateConsultingCache({ redis: fakeRedisHandle(client, true), logger });
    await invalidateLawsCache({ redis: fakeRedisHandle(client, true), logger });
    expect(client.values.has(CONSULTING_CACHE_KEY)).toBe(false);
    expect(client.values.has(LAWS_CACHE_KEY)).toBe(false);

    client.mode = 'fail';
    await expect(
      invalidateConsultingCache({ redis: fakeRedisHandle(client, true), logger }),
    ).resolves.toBeUndefined();
    await expect(
      invalidateLawsCache({ redis: fakeRedisHandle(client, true), logger }),
    ).resolves.toBeUndefined();
    expect(lines.some((l) => l.level === LEVEL.warn)).toBe(true);
  });
});

describe('GET /api/consulting and /api/laws routes (unit)', () => {
  it('returns validated payloads, slices by size, and returns 422 on invalid query params', async () => {
    const client = new FakeRedisClient();
    client.values.set(
      CONSULTING_CACHE_KEY,
      JSON.stringify({ cases: [sampleCase, sampleSecondCase] }),
    );
    client.values.set(LAWS_CACHE_KEY, JSON.stringify({ items: [sampleLaw, sampleSecondLaw] }));

    const { app } = buildTestApp({
      redis: fakeRedisHandle(client, true),
      db: { ...fakeDb(), db: makeConsultingDb({}) },
    });

    const casesRes = await request(app).get('/api/consulting?size=1');
    expect(casesRes.status).toBe(200);
    expect(consultingResponseSchema.parse(casesRes.body)).toEqual({ cases: [sampleCase] });

    const lawsRes = await request(app).get('/api/laws?size=1');
    expect(lawsRes.status).toBe(200);
    expect(lawsResponseSchema.parse(lawsRes.body)).toEqual({ items: [sampleLaw] });

    expect((await request(app).get('/api/consulting?size=51')).status).toBe(422);
    expect((await request(app).get('/api/consulting?extra=1')).status).toBe(422);
    expect((await request(app).get('/api/laws?size=51')).status).toBe(422);
    expect((await request(app).get('/api/laws?extra=1')).status).toBe(422);
  });
});
