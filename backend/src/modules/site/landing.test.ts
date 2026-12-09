import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { captureLogger, LEVEL } from '../../../tests/helpers/capture-logger.js';
import { fakeDb } from '../../../tests/helpers/fake-db.js';
import { FakeRedisClient, fakeRedisHandle } from '../../../tests/helpers/fake-redis.js';
import { errorBody } from '../../../tests/helpers/http.js';
import { buildTestApp } from '../../../tests/helpers/test-app.js';
import {
  LANDING_CACHE_PREFIX,
  LANDING_CACHE_TTL_SECONDS,
  LANDING_LIST_CACHE_KEY,
  LANDING_SLUG_MAX,
} from '../../core/config/constants.js';
import { LANDING_SLUGS } from '../../core/config/site.js';
import type { LandingSlug } from '../../core/config/site.js';
import type { RootDatabase } from '../../core/db/tx.js';
import { publicLandingListResponseSchema, publicLandingResponseSchema } from './landing.schema.js';
import {
  createLandingService,
  invalidateLandingCache,
  toLandingPageDto,
} from './landing.service.js';
import type { LandingRow } from './site.repository.js';

function makeLandingRow(
  slug: LandingSlug,
  updatedAt = new Date('2026-12-01T10:00:00.000Z'),
): LandingRow {
  return {
    slug,
    title: { uz: `Title ${slug}` },
    description: { uz: `Description ${slug}` },
    keywords: { uz: `keywords, ${slug}` },
    pill: { uz: `Pill ${slug}` },
    h1: { uz: `H1 ${slug}` },
    lead: { uz: `Lead ${slug}` },
    blocks: [{ heading: { uz: 'Heading 1' }, body: { uz: 'Body 1' } }],
    updatedAt,
  };
}

function makeLandingDb(rows: LandingRow[]) {
  const where = vi.fn().mockResolvedValue(rows);
  const from = vi.fn().mockReturnValue({ where });
  const select = vi.fn().mockReturnValue({ from });
  return { select } as unknown as RootDatabase;
}

describe('landing service (unit)', () => {
  it('converts a LandingRow to LandingPageDto and parses blocks', () => {
    const row = makeLandingRow(LANDING_SLUGS[0]);
    const dto = toLandingPageDto(row);
    expect(dto.updatedAt).toBe('2026-12-01T10:00:00.000Z');
    expect(dto.blocks).toEqual([{ heading: { uz: 'Heading 1' }, body: { uz: 'Body 1' } }]);

    expect(() => toLandingPageDto({ ...row, blocks: [] })).toThrow();
  });

  it('returns cached landing page on Redis hit without querying Postgres', async () => {
    const slug = LANDING_SLUGS[0];
    const client = new FakeRedisClient();
    const cached = { item: toLandingPageDto(makeLandingRow(slug)) };
    client.values.set(`${LANDING_CACHE_PREFIX}${slug}`, JSON.stringify(cached));

    const db = makeLandingDb([]);
    const { logger } = captureLogger();
    const service = createLandingService({
      db,
      redis: fakeRedisHandle(client, true),
      logger,
    });

    const result = await service.getBySlug(slug);
    expect(result).toEqual(cached);
    expect((db as unknown as { select: ReturnType<typeof vi.fn> }).select).not.toHaveBeenCalled();
    expect(client.calls).toEqual([`get:${LANDING_CACHE_PREFIX}${slug}`]);
  });

  it('populates Redis cache on miss with 3600s TTL and invalidates both slug and list caches', async () => {
    const slug = LANDING_SLUGS[1];
    const row = makeLandingRow(slug);
    const db = makeLandingDb([row]);
    const client = new FakeRedisClient();
    const { logger } = captureLogger();
    const redis = fakeRedisHandle(client, true);
    const service = createLandingService({ db, redis, logger });

    const result = await service.getBySlug(slug);
    expect(publicLandingResponseSchema.parse(result)).toEqual({
      item: toLandingPageDto(row),
    });
    expect(client.ttlExArgs.get(`${LANDING_CACHE_PREFIX}${slug}`)).toBe(LANDING_CACHE_TTL_SECONDS);

    client.values.set(LANDING_LIST_CACHE_KEY, JSON.stringify({ items: [toLandingPageDto(row)] }));
    await invalidateLandingCache({ redis, logger, slug });
    expect(client.values.has(`${LANDING_CACHE_PREFIX}${slug}`)).toBe(false);
    expect(client.values.has(LANDING_LIST_CACHE_KEY)).toBe(false);
  });

  it('falls back to Postgres when Redis hangs, fails, or holds corrupt JSON', async () => {
    const slug = LANDING_SLUGS[2];
    const row = makeLandingRow(slug);
    const db = makeLandingDb([row]);
    const client = new FakeRedisClient();
    client.mode = 'hang';
    const { logger, lines } = captureLogger();
    const service = createLandingService({
      db,
      redis: fakeRedisHandle(client, true),
      logger,
      cacheTimeoutMs: 15,
    });

    const expected = { item: toLandingPageDto(row) };
    await expect(service.getBySlug(slug)).resolves.toEqual(expected);

    client.mode = 'fail';
    await expect(service.getBySlug(slug)).resolves.toEqual(expected);

    client.mode = 'ok';
    client.values.set(`${LANDING_CACHE_PREFIX}${slug}`, JSON.stringify({ item: 'bad' }));
    await expect(service.getBySlug(slug)).resolves.toEqual(expected);
    expect(lines.some((l) => l.level === LEVEL.warn)).toBe(true);
  });

  it('throws NOT_FOUND without touching Redis or Postgres when slug is not in LANDING_SLUGS', async () => {
    const client = new FakeRedisClient();
    const db = makeLandingDb([]);
    const { logger } = captureLogger();
    const service = createLandingService({
      db,
      redis: fakeRedisHandle(client, true),
      logger,
    });

    await expect(service.getBySlug('unknown-page')).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });
    expect((db as unknown as { select: ReturnType<typeof vi.fn> }).select).not.toHaveBeenCalled();
    expect(client.calls).toEqual([]);
  });

  it('lists landing pages sorted by LANDING_SLUGS order and caches the list', async () => {
    const reversed = [...LANDING_SLUGS].reverse().map((s) => makeLandingRow(s));
    const db = makeLandingDb(reversed);
    const client = new FakeRedisClient();
    const { logger } = captureLogger();
    const service = createLandingService({
      db,
      redis: fakeRedisHandle(client, true),
      logger,
    });

    const result = await service.list();
    expect(publicLandingListResponseSchema.parse(result).items.map((i) => i.slug)).toEqual([
      ...LANDING_SLUGS,
    ]);
    expect(client.ttlExArgs.get(LANDING_LIST_CACHE_KEY)).toBe(LANDING_CACHE_TTL_SECONDS);

    const hit = await service.list();
    expect(hit).toEqual(result);
    expect((db as unknown as { select: ReturnType<typeof vi.fn> }).select).toHaveBeenCalledTimes(1);
  });
});

describe('GET /api/landing routes (unit)', () => {
  it('returns 200 for GET /api/landing and GET /api/landing/:slug', async () => {
    const rows = LANDING_SLUGS.map((s) => makeLandingRow(s));
    const slug = LANDING_SLUGS[0];
    const singleRow = rows[0];
    const where = vi.fn().mockImplementation(() => Promise.resolve(rows));
    const from = vi.fn().mockReturnValue({ where });
    const select = vi.fn().mockReturnValue({ from });
    const db = { select } as unknown as RootDatabase;

    const client = new FakeRedisClient();
    const { app } = buildTestApp({
      redis: fakeRedisHandle(client, true),
      db: { ...fakeDb(), db },
    });

    const listRes = await request(app).get('/api/landing');
    expect(listRes.status).toBe(200);
    expect(publicLandingListResponseSchema.parse(listRes.body).items).toHaveLength(
      LANDING_SLUGS.length,
    );

    where.mockResolvedValueOnce(singleRow ? [singleRow] : []);
    const itemRes = await request(app).get(`/api/landing/${slug}`);
    expect(itemRes.status).toBe(200);
    expect(publicLandingResponseSchema.parse(itemRes.body).item.slug).toBe(slug);
  });

  it('returns 200 on Redis cache hit and falls back to Postgres on Redis failure', async () => {
    const slug = LANDING_SLUGS[0];
    const row = makeLandingRow(slug);
    const cached = { item: toLandingPageDto(row) };
    const client = new FakeRedisClient();
    client.values.set(`${LANDING_CACHE_PREFIX}${slug}`, JSON.stringify(cached));

    const db = makeLandingDb([row]);
    const { app } = buildTestApp({
      redis: fakeRedisHandle(client, true),
      db: { ...fakeDb(), db },
    });

    const hitRes = await request(app).get(`/api/landing/${slug}`);
    expect(hitRes.status).toBe(200);
    expect(hitRes.body).toEqual(cached);
    expect((db as unknown as { select: ReturnType<typeof vi.fn> }).select).not.toHaveBeenCalled();

    client.mode = 'fail';
    const fallbackRes = await request(app).get(`/api/landing/${slug}`);
    expect(fallbackRes.status).toBe(200);
    expect(fallbackRes.body).toEqual(cached);
    expect((db as unknown as { select: ReturnType<typeof vi.fn> }).select).toHaveBeenCalledTimes(1);
  });

  it('returns 404 for unknown slug and 422 for slug > 80 chars or invalid characters', async () => {
    const client = new FakeRedisClient();
    const db = makeLandingDb([]);
    const { app } = buildTestApp({
      redis: fakeRedisHandle(client, true),
      db: { ...fakeDb(), db },
    });

    const unknownRes = await request(app).get('/api/landing/unknown-page');
    expect(unknownRes.status).toBe(404);
    expect(errorBody(unknownRes).error.code).toBe('NOT_FOUND');

    const tooLongSlug = 'a'.repeat(LANDING_SLUG_MAX + 1);
    const tooLongRes = await request(app).get(`/api/landing/${tooLongSlug}`);
    expect(tooLongRes.status).toBe(422);
    expect(errorBody(tooLongRes).error.code).toBe('VALIDATION_ERROR');

    for (const badSlug of ['Bad_Slug', 'foo.html', "a';--"]) {
      const badRes = await request(app).get(`/api/landing/${encodeURIComponent(badSlug)}`);
      expect(badRes.status).toBe(422);
      expect(errorBody(badRes).error.code).toBe('VALIDATION_ERROR');
    }
  });
});
