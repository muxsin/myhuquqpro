import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { captureLogger, LEVEL } from '../../../tests/helpers/capture-logger.js';
import { fakeDb } from '../../../tests/helpers/fake-db.js';
import { FakeRedisClient, fakeRedisHandle } from '../../../tests/helpers/fake-redis.js';
import { buildTestApp } from '../../../tests/helpers/test-app.js';
import { CONTENT_CACHE_TTL_SECONDS, LEGAL_ENGLISH_CACHE_KEY } from '../../core/config/constants.js';
import { legalTerms } from '../../core/db/schema/content.js';
import type { RootDatabase } from '../../core/db/tx.js';
import { legalEnglishResponseSchema } from './legal-english.schema.js';
import { createLegalEnglishService, invalidateLegalEnglishCache } from './legal-english.service.js';

function makeLegalEnglishDb(options: { termRows?: unknown[]; collocationRows?: unknown[] }) {
  const select = vi.fn().mockImplementation(() => ({
    from: vi.fn().mockImplementation((table: unknown) => {
      const rows =
        table === legalTerms ? (options.termRows ?? []) : (options.collocationRows ?? []);
      return { orderBy: vi.fn().mockResolvedValue(rows) };
    }),
  }));
  return { select } as unknown as RootDatabase;
}

const sampleTerm = {
  id: 'contract',
  en: 'Contract',
  translation: { uz: 'Shartnoma' },
  category: 'Fuqarolik',
  example: 'The parties signed a contract.',
  position: 1,
};

const sampleSecondTerm = {
  id: 'plaintiff',
  en: 'Plaintiff',
  translation: { uz: 'Daʼvogar' },
  category: 'Protsess',
  example: null,
  position: 2,
};

const sampleCollocation = {
  id: '01950000-0000-7000-8000-000000000401',
  position: 1,
  phrase: 'breach of contract',
  meaning: { uz: 'shartnomani buzish' },
};

describe('legal-english service (unit)', () => {
  it('returns cached terms and collocations on Redis hit without querying Postgres', async () => {
    const client = new FakeRedisClient();
    const cached = { terms: [sampleTerm], collocations: [sampleCollocation] };
    client.values.set(LEGAL_ENGLISH_CACHE_KEY, JSON.stringify(cached));

    const db = makeLegalEnglishDb({});
    const { logger } = captureLogger();
    const service = createLegalEnglishService({
      db,
      redis: fakeRedisHandle(client, true),
      logger,
    });

    expect(await service.listAll({})).toEqual(cached);
    expect((db as unknown as { select: ReturnType<typeof vi.fn> }).select).not.toHaveBeenCalled();
    expect(client.calls).toEqual([`get:${LEGAL_ENGLISH_CACHE_KEY}`]);
  });

  it('populates Redis cache on miss with 600s TTL and falls back on Redis failure/hang/corrupt JSON', async () => {
    const db = makeLegalEnglishDb({
      termRows: [sampleTerm],
      collocationRows: [sampleCollocation],
    });
    const client = new FakeRedisClient();
    const { logger, lines } = captureLogger();
    const service = createLegalEnglishService({
      db,
      redis: fakeRedisHandle(client, true),
      logger,
      cacheTimeoutMs: 15,
    });

    const expected = { terms: [sampleTerm], collocations: [sampleCollocation] };
    expect(await service.listAll({})).toEqual(expected);
    expect(client.ttlExArgs.get(LEGAL_ENGLISH_CACHE_KEY)).toBe(CONTENT_CACHE_TTL_SECONDS);

    client.mode = 'hang';
    expect(await service.listAll({})).toEqual(expected);

    client.mode = 'fail';
    expect(await service.listAll({})).toEqual(expected);

    client.mode = 'ok';
    client.values.set(LEGAL_ENGLISH_CACHE_KEY, JSON.stringify({ terms: [{ bad: true }] }));
    expect(await service.listAll({})).toEqual(expected);
    expect(lines.some((l) => l.level === LEVEL.warn)).toBe(true);
  });

  it('invalidates legal-english cache key without throwing on Redis failure', async () => {
    const client = new FakeRedisClient();
    client.values.set(
      LEGAL_ENGLISH_CACHE_KEY,
      JSON.stringify({ terms: [sampleTerm], collocations: [sampleCollocation] }),
    );
    const { logger, lines } = captureLogger();

    await invalidateLegalEnglishCache({ redis: fakeRedisHandle(client, true), logger });
    expect(client.values.has(LEGAL_ENGLISH_CACHE_KEY)).toBe(false);

    client.mode = 'fail';
    await expect(
      invalidateLegalEnglishCache({ redis: fakeRedisHandle(client, true), logger }),
    ).resolves.toBeUndefined();
    expect(lines.some((l) => l.level === LEVEL.warn)).toBe(true);
  });
});

describe('GET /api/legal-english route (unit)', () => {
  it('slices terms by size while keeping collocations and returns 422 on invalid query params', async () => {
    const client = new FakeRedisClient();
    client.values.set(
      LEGAL_ENGLISH_CACHE_KEY,
      JSON.stringify({ terms: [sampleTerm, sampleSecondTerm], collocations: [sampleCollocation] }),
    );

    const { app } = buildTestApp({
      redis: fakeRedisHandle(client, true),
      db: { ...fakeDb(), db: makeLegalEnglishDb({}) },
    });

    const res = await request(app).get('/api/legal-english?size=1');
    expect(res.status).toBe(200);
    expect(legalEnglishResponseSchema.parse(res.body)).toEqual({
      terms: [sampleTerm],
      collocations: [sampleCollocation],
    });

    expect((await request(app).get('/api/legal-english?size=51')).status).toBe(422);
    expect((await request(app).get('/api/legal-english?extra=1')).status).toBe(422);
  });
});
