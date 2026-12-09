import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { captureLogger, LEVEL } from '../../../tests/helpers/capture-logger.js';
import { fakeDb } from '../../../tests/helpers/fake-db.js';
import { FakeRedisClient, fakeRedisHandle } from '../../../tests/helpers/fake-redis.js';
import { errorBody } from '../../../tests/helpers/http.js';
import { buildTestApp } from '../../../tests/helpers/test-app.js';
import { CACHE_TTL, searchCacheKey } from '../../core/cache/keys.js';
import { SEARCH_QUERY_MAX, SEARCH_RATE_LIMIT } from '../../core/config/constants.js';
import type { RootDatabase } from '../../core/db/tx.js';
import { escapeLike } from './search.repository.js';
import { searchResponseSchema } from './search.schema.js';
import { createSearchService, normalizeSearchText, resolveSearchLocale } from './search.service.js';

function makeSearchDb(
  results: {
    questions?: unknown[];
    cheatsheet?: unknown[];
    laws?: unknown[];
    articles?: unknown[];
    terms?: unknown[];
  } = {},
) {
  const mkLimit = (rows: unknown[]) => {
    const limit = vi.fn().mockResolvedValue(rows);
    const orderBy = vi.fn().mockReturnValue({ limit });
    const where = vi.fn().mockReturnValue({ orderBy });
    const from = vi.fn().mockReturnValue({ where });
    return { from };
  };

  const select = vi
    .fn()
    .mockReturnValueOnce(mkLimit(results.questions ?? []))
    .mockReturnValueOnce(mkLimit(results.cheatsheet ?? []))
    .mockReturnValueOnce(mkLimit(results.laws ?? []))
    .mockReturnValueOnce(mkLimit(results.articles ?? []))
    .mockReturnValueOnce(mkLimit(results.terms ?? []));

  return { select } as unknown as RootDatabase;
}

describe('search helpers (unit)', () => {
  it('normalizes whitespace, case, and all Uzbek apostrophe variants', () => {
    expect(normalizeSearchText('  Mehnat  ')).toBe('mehnat');
    expect(normalizeSearchText('O\u02bbzbekiston')).toBe("o'zbekiston");
    expect(normalizeSearchText('O\u02bczbekiston')).toBe("o'zbekiston");
    expect(normalizeSearchText('O\u2018zbekiston')).toBe("o'zbekiston");
    expect(normalizeSearchText('O\u2019zbekiston')).toBe("o'zbekiston");
    expect(normalizeSearchText('O`zbekiston')).toBe("o'zbekiston");
  });

  it('escapes LIKE wildcards and backslashes', () => {
    expect(escapeLike('100%_test\\x')).toBe('100\\%\\_test\\\\x');
  });

  it('resolves locale from query, Accept-Language, or default uz', () => {
    expect(resolveSearchLocale('en', 'ru-RU,uz;q=0.9')).toBe('en');
    expect(resolveSearchLocale(undefined, 'ru-RU,ru;q=0.9')).toBe('ru');
    expect(resolveSearchLocale(undefined, 'en-US,en;q=0.9')).toBe('en');
    expect(resolveSearchLocale(undefined, 'fr-FR')).toBe('uz');
    expect(resolveSearchLocale(undefined, undefined)).toBe('uz');
  });
});

describe('search service (unit)', () => {
  it('returns cached search response on Redis hit without querying Postgres', async () => {
    const client = new FakeRedisClient();
    const key = searchCacheKey('uz', 'mehnat');
    const cached = {
      questions: [
        {
          id: 'q1',
          topicId: 'mehnat',
          title: 'Mehnat shartnomasi',
          link: '/testlar/mehnat',
        },
      ],
      cheatsheet: [],
      laws: [],
      articles: [],
      terms: [],
    };
    client.values.set(key, JSON.stringify(cached));

    const db = makeSearchDb();
    const { logger } = captureLogger();
    const service = createSearchService({
      db,
      redis: fakeRedisHandle(client, true),
      logger,
    });

    const result = await service.search('  Mehnat ', 'uz');
    expect(result).toEqual(cached);
    expect((db as unknown as { select: ReturnType<typeof vi.fn> }).select).not.toHaveBeenCalled();
    expect(client.calls).toEqual([`get:${key}`]);
  });

  it('maps database rows with localized text and links and writes 60s Redis cache on miss', async () => {
    const db = makeSearchDb({
      questions: [
        {
          id: 'q1',
          topicId: 'mehnat',
          text: { uz: 'Mehnat kodeksi', ru: 'Трудовой кодекс' },
        },
      ],
      cheatsheet: [
        {
          id: 'cs1',
          position: 3,
          topic: { uz: 'Mehnat', ru: 'Труд' },
          metric: { uz: "Ta'til", ru: 'Отпуск' },
          rule: { uz: '21 kun', ru: '21 день' },
        },
      ],
      laws: [
        {
          id: 'law1',
          position: 5,
          number: "O'RQ-798",
          title: { uz: 'Mehnat kodeksi' },
        },
      ],
      articles: [
        {
          id: 'art1',
          slug: 'mehnat-tatili',
          title: { uz: "Mehnat ta'tili", ru: 'Трудовой отпуск' },
          summary: { uz: 'Qisqacha', ru: 'Кратко' },
        },
      ],
      terms: [
        {
          id: 'term_1',
          en: 'Labor contract',
          translation: { uz: 'Mehnat shartnomasi', ru: 'Трудовой договор' },
          category: 'labor',
        },
      ],
    });

    const client = new FakeRedisClient();
    const { logger } = captureLogger();
    const service = createSearchService({
      db,
      redis: fakeRedisHandle(client, true),
      logger,
    });

    const result = await service.search('mehnat', 'ru');
    expect(searchResponseSchema.parse(result)).toEqual({
      questions: [
        {
          id: 'q1',
          topicId: 'mehnat',
          title: 'Трудовой кодекс',
          link: '/testlar/mehnat',
        },
      ],
      cheatsheet: [
        {
          id: 'cs1',
          title: 'Труд — Отпуск',
          rule: '21 день',
          link: '/shpargalka#cs-3',
        },
      ],
      laws: [
        {
          id: 'law1',
          number: "O'RQ-798",
          title: 'Mehnat kodeksi',
          link: '/maslahat#law-5',
        },
      ],
      articles: [
        {
          id: 'art1',
          slug: 'mehnat-tatili',
          title: 'Трудовой отпуск',
          summary: 'Кратко',
          link: '/maqolalar/mehnat-tatili',
        },
      ],
      terms: [
        {
          id: 'term_1',
          title: 'Labor contract',
          translation: 'Трудовой договор',
          category: 'labor',
          link: '/legal-english#term_1',
        },
      ],
    });

    const key = searchCacheKey('ru', 'mehnat');
    expect(client.ttlExArgs.get(key)).toBe(CACHE_TTL.search);
  });

  it('falls back to Postgres when Redis hangs, fails, or holds corrupt JSON', async () => {
    const client = new FakeRedisClient();
    client.mode = 'hang';
    const { logger, lines } = captureLogger();
    const service = createSearchService({
      db: makeSearchDb(),
      redis: fakeRedisHandle(client, true),
      logger,
      cacheTimeoutMs: 15,
    });

    const first = await service.search('mehnat', 'uz');
    expect(first).toEqual({
      questions: [],
      cheatsheet: [],
      laws: [],
      articles: [],
      terms: [],
    });

    client.mode = 'fail';
    const service2 = createSearchService({
      db: makeSearchDb(),
      redis: fakeRedisHandle(client, true),
      logger,
      cacheTimeoutMs: 15,
    });
    await expect(service2.search('mehnat', 'uz')).resolves.toEqual(first);

    client.mode = 'ok';
    client.values.set(searchCacheKey('uz', 'mehnat'), JSON.stringify({ broken: true }));
    const service3 = createSearchService({
      db: makeSearchDb(),
      redis: fakeRedisHandle(client, true),
      logger,
    });
    await expect(service3.search('mehnat', 'uz')).resolves.toEqual(first);
    expect(lines.some((l) => l.level === LEVEL.warn)).toBe(true);
  });
});

describe('GET /api/search route (unit)', () => {
  it('returns 200 on valid query and strips unknown query params', async () => {
    const client = new FakeRedisClient();
    client.values.set(
      searchCacheKey('uz', 'mehnat'),
      JSON.stringify({ questions: [], cheatsheet: [], laws: [], articles: [], terms: [] }),
    );
    const { app } = buildTestApp({
      redis: fakeRedisHandle(client, true),
      db: { ...fakeDb(), db: makeSearchDb() },
    });

    const res = await request(app).get('/api/search?q=mehnat&unexpected=1&admin=true');
    expect(res.status).toBe(200);
    expect(searchResponseSchema.parse(res.body)).toEqual({
      questions: [],
      cheatsheet: [],
      laws: [],
      articles: [],
      terms: [],
    });
  });

  it('returns 404 for unknown sub-route', async () => {
    const { app } = buildTestApp({
      db: { ...fakeDb(), db: makeSearchDb() },
    });

    const res = await request(app).get('/api/search/unknown?q=mehnat');
    expect(res.status).toBe(404);
    expect(errorBody(res).error.code).toBe('NOT_FOUND');
  });

  it('returns 422 for missing, empty, 1-char, 101-char q, NUL byte, or invalid locale', async () => {
    const { app } = buildTestApp({
      db: { ...fakeDb(), db: makeSearchDb() },
    });

    for (const url of [
      '/api/search',
      '/api/search?q=',
      '/api/search?q=%20%20%20',
      '/api/search?q=a',
      `/api/search?q=${'a'.repeat(SEARCH_QUERY_MAX + 1)}`,
      '/api/search?q=aa%00',
      '/api/search?q=mehnat&locale=fr',
    ]) {
      const res = await request(app).get(url);
      expect(res.status, `expected 422 for ${url}`).toBe(422);
      expect(errorBody(res).error.code).toBe('VALIDATION_ERROR');
    }
  });

  it('allows trimmed q of exact max length 100', async () => {
    const maxQ = 'a'.repeat(SEARCH_QUERY_MAX);
    const client = new FakeRedisClient();
    client.values.set(
      searchCacheKey('uz', maxQ),
      JSON.stringify({ questions: [], cheatsheet: [], laws: [], articles: [], terms: [] }),
    );
    const { app } = buildTestApp({
      redis: fakeRedisHandle(client, true),
      db: { ...fakeDb(), db: makeSearchDb() },
    });

    const res = await request(app).get(`/api/search?q=${encodeURIComponent(`  ${maxQ}  `)}`);
    expect(res.status).toBe(200);
  });

  it('rate limits after 30 requests per minute per IP with 429', async () => {
    const client = new FakeRedisClient();
    client.values.set(
      searchCacheKey('uz', 'mehnat'),
      JSON.stringify({ questions: [], cheatsheet: [], laws: [], articles: [], terms: [] }),
    );
    const { app } = buildTestApp({
      redis: fakeRedisHandle(client, true),
      db: { ...fakeDb(), db: makeSearchDb() },
    });

    for (let i = 0; i < SEARCH_RATE_LIMIT; i += 1) {
      const res = await request(app).get('/api/search?q=mehnat');
      expect(res.status).toBe(200);
    }

    const limited = await request(app).get('/api/search?q=mehnat');
    expect(limited.status).toBe(429);
    expect(errorBody(limited).error.code).toBe('RATE_LIMITED');
  });
});
