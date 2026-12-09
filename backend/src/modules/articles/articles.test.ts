import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { captureLogger, LEVEL } from '../../../tests/helpers/capture-logger.js';
import { fakeDb } from '../../../tests/helpers/fake-db.js';
import { FakeRedisClient, fakeRedisHandle } from '../../../tests/helpers/fake-redis.js';
import { errorBody } from '../../../tests/helpers/http.js';
import { buildTestApp } from '../../../tests/helpers/test-app.js';
import { articleListCacheKey, articleSlugCacheKey, CACHE_TTL } from '../../core/cache/keys.js';
import { ARTICLE_SLUG_MAX } from '../../core/config/articles.js';
import type { RootDatabase } from '../../core/db/tx.js';
import { articleDetailResponseSchema, articleListResponseSchema } from './articles.schema.js';
import { createArticlesService, resolveArticleLocale } from './articles.service.js';

const sampleRow = {
  id: '0193a6f4-6c2e-7b3a-9c1d-2f4e5a6b7c8d',
  legacyId: 'art1',
  slug: 'konstitutsiya-asoslari',
  category: 'konstitutsiya',
  relatedTopicId: 'konstitutsiya',
  title: {
    uz: 'Konstitutsiya asoslari',
    ru: 'Основы Конституции',
  },
  summary: {
    uz: 'Oʻzbekiston Respublikasi Konstitutsiyasining asosiy tamoyillari.',
    ru: 'Основные принципы Конституции Республики Узбекистан.',
  },
  body: {
    uz: '## Kirish\n\nMatn birinchi qism.',
  },
  authorName: 'Nodirbek Jalilov',
  publishedAt: new Date('2026-01-15T00:00:00.000Z'),
  updatedAt: new Date('2026-01-16T00:00:00.000Z'),
  readingMinutes: 3,
};

const sampleCardRow = {
  id: sampleRow.id,
  legacyId: sampleRow.legacyId,
  slug: sampleRow.slug,
  category: sampleRow.category,
  relatedTopicId: sampleRow.relatedTopicId,
  title: sampleRow.title,
  summary: sampleRow.summary,
  hasRuBody: false,
  hasEnBody: false,
  authorName: sampleRow.authorName,
  publishedAt: sampleRow.publishedAt,
  updatedAt: sampleRow.updatedAt,
  readingMinutes: sampleRow.readingMinutes,
};

const relatedRow = {
  ...sampleCardRow,
  id: '0193a6f4-6c2e-7b3a-9c1d-2f4e5a6b7c8e',
  legacyId: null,
  slug: 'konstitutsiya-huquqlari',
  title: { uz: 'Konstitutsiyaviy huquqlar' },
  summary: { uz: 'Fuqarolarning konstitutsiyaviy huquq va erkinliklari.' },
  readingMinutes: 2,
};

function makeListDb(rows: unknown[], total = rows.length) {
  const countWhere = vi.fn().mockResolvedValue([{ total }]);
  const countFrom = vi.fn().mockReturnValue({ where: countWhere });

  const offset = vi.fn().mockResolvedValue(rows);
  const limit = vi.fn().mockReturnValue({ offset });
  const orderBy = vi.fn().mockReturnValue({ limit });
  const listWhere = vi.fn().mockReturnValue({ orderBy });
  const listFrom = vi.fn().mockReturnValue({ where: listWhere });

  const select = vi
    .fn()
    .mockReturnValueOnce({ from: countFrom })
    .mockReturnValueOnce({ from: listFrom });

  return { select } as unknown as RootDatabase;
}

function makeDetailDb(row: unknown, related: unknown[] = []) {
  const mainLimit = vi.fn().mockResolvedValue(row ? [row] : []);
  const mainWhere = vi.fn().mockReturnValue({ limit: mainLimit });
  const mainFrom = vi.fn().mockReturnValue({ where: mainWhere });

  const relLimit = vi.fn().mockResolvedValue(related);
  const relOrderBy = vi.fn().mockReturnValue({ limit: relLimit });
  const relWhere = vi.fn().mockReturnValue({ orderBy: relOrderBy });
  const relFrom = vi.fn().mockReturnValue({ where: relWhere });

  const select = vi
    .fn()
    .mockReturnValueOnce({ from: mainFrom })
    .mockReturnValueOnce({ from: relFrom });

  return { select } as unknown as RootDatabase;
}

describe('resolveArticleLocale', () => {
  it('prefers explicit query locale, else first matching Accept-Language prefix, else uz', () => {
    expect(resolveArticleLocale('en', 'ru-RU,uz;q=0.9')).toBe('en');
    expect(resolveArticleLocale(undefined, 'ru-RU,ru;q=0.9,en;q=0.8')).toBe('ru');
    expect(resolveArticleLocale(undefined, 'en-US,en;q=0.9')).toBe('en');
    expect(resolveArticleLocale(undefined, 'uz-Latn,ru;q=0.8')).toBe('uz');
    expect(resolveArticleLocale(undefined, 'fr-FR,de;q=0.8')).toBe('uz');
    expect(resolveArticleLocale(undefined, undefined)).toBe('uz');
    expect(resolveArticleLocale(undefined, ['ru'])).toBe('uz');
  });
});

describe('articles service (unit)', () => {
  it('returns cached list on Redis hit without querying Postgres', async () => {
    const client = new FakeRedisClient();
    const key = articleListCacheKey('uz', 'konstitutsiya', 1, 20);
    const cached = {
      items: [
        {
          id: sampleRow.id,
          legacyId: sampleRow.legacyId,
          slug: sampleRow.slug,
          category: sampleRow.category,
          relatedTopicId: sampleRow.relatedTopicId,
          title: sampleRow.title.uz,
          summary: sampleRow.summary.uz,
          authorName: sampleRow.authorName,
          publishedAt: sampleRow.publishedAt.toISOString(),
          updatedAt: sampleRow.updatedAt.toISOString(),
          readingMinutes: sampleRow.readingMinutes,
          contentLocale: 'uz' as const,
        },
      ],
      page: 1,
      size: 20,
      total: 1,
    };
    client.values.set(key, JSON.stringify(cached));

    const db = makeListDb([]);
    const { logger } = captureLogger();
    const service = createArticlesService({
      db,
      redis: fakeRedisHandle(client, true),
      logger,
    });

    const result = await service.listPublished({
      category: 'konstitutsiya',
      page: 1,
      size: 20,
      locale: 'uz',
    });
    expect(result).toEqual(cached);
    expect((db as unknown as { select: ReturnType<typeof vi.fn> }).select).not.toHaveBeenCalled();
    expect(client.calls).toEqual([`get:${key}`]);
  });

  it('populates Redis cache on list miss with 600s TTL and falls back body locale to uz', async () => {
    const db = makeListDb([sampleCardRow], 1);
    const client = new FakeRedisClient();
    const { logger } = captureLogger();
    const service = createArticlesService({
      db,
      redis: fakeRedisHandle(client, true),
      logger,
    });

    const result = await service.listPublished({
      category: undefined,
      page: 1,
      size: 20,
      locale: 'ru',
    });
    const key = articleListCacheKey('ru', undefined, 1, 20);

    expect(result.items[0]).toMatchObject({
      slug: sampleRow.slug,
      title: 'Основы Конституции',
      summary: 'Основные принципы Конституции Республики Узбекистан.',
      contentLocale: 'uz',
    });
    expect(result.items[0]).not.toHaveProperty('body');
    expect(result.items[0]).not.toHaveProperty('html');
    expect(client.ttlExArgs.get(key)).toBe(CACHE_TTL.articles);
  });

  it('falls back to Postgres on list when Redis hangs, fails, or holds corrupt JSON', async () => {
    const client = new FakeRedisClient();
    const { logger, lines } = captureLogger();

    client.mode = 'hang';
    const serviceHang = createArticlesService({
      db: makeListDb([sampleCardRow], 1),
      redis: fakeRedisHandle(client, true),
      logger,
      cacheTimeoutMs: 15,
    });
    expect((await serviceHang.listPublished({ page: 1, size: 20, locale: 'uz' })).total).toBe(1);

    client.mode = 'fail';
    const serviceFail = createArticlesService({
      db: makeListDb([sampleCardRow], 1),
      redis: fakeRedisHandle(client, true),
      logger,
      cacheTimeoutMs: 15,
    });
    expect((await serviceFail.listPublished({ page: 1, size: 20, locale: 'uz' })).total).toBe(1);

    client.mode = 'ok';
    client.values.set(articleListCacheKey('uz', undefined, 1, 20), '{bad-json');
    const serviceCorrupt = createArticlesService({
      db: makeListDb([sampleCardRow], 1),
      redis: fakeRedisHandle(client, true),
      logger,
      cacheTimeoutMs: 15,
    });
    expect((await serviceCorrupt.listPublished({ page: 1, size: 20, locale: 'uz' })).total).toBe(1);
    expect(lines.filter((l) => l.level === LEVEL.warn).length).toBeGreaterThanOrEqual(3);
  });

  it('skips Redis cache write on empty page > 1 while caching empty page 1', async () => {
    const client = new FakeRedisClient();
    const { logger } = captureLogger();

    const emptyPage2Service = createArticlesService({
      db: makeListDb([], 0),
      redis: fakeRedisHandle(client, true),
      logger,
    });
    const page2 = await emptyPage2Service.listPublished({ page: 2, size: 20, locale: 'uz' });
    expect(page2).toEqual({ items: [], page: 2, size: 20, total: 0 });
    expect(client.values.has(articleListCacheKey('uz', undefined, 2, 20))).toBe(false);

    const emptyPage1Service = createArticlesService({
      db: makeListDb([], 0),
      redis: fakeRedisHandle(client, true),
      logger,
    });
    await emptyPage1Service.listPublished({ page: 1, size: 20, locale: 'uz' });
    expect(client.values.has(articleListCacheKey('uz', undefined, 1, 20))).toBe(true);
  });

  it('rejects invalid slugs with 404 before hitting Redis or Postgres', async () => {
    const client = new FakeRedisClient();
    const db = makeDetailDb(sampleRow);
    const { logger } = captureLogger();
    const service = createArticlesService({
      db,
      redis: fakeRedisHandle(client, true),
      logger,
    });

    for (const badSlug of [
      '',
      'Invalid_Slug',
      'has space',
      '-lead',
      'a'.repeat(ARTICLE_SLUG_MAX + 1),
    ]) {
      await expect(service.getPublishedBySlug(badSlug, 'uz')).rejects.toMatchObject({
        code: 'NOT_FOUND',
        status: 404,
      });
    }
    expect(client.calls).toEqual([]);
    expect((db as unknown as { select: ReturnType<typeof vi.fn> }).select).not.toHaveBeenCalled();
  });

  it('renders markdown, caches detail with 600s TTL, and serves cache hits', async () => {
    const db = makeDetailDb(sampleRow, [relatedRow]);
    const client = new FakeRedisClient();
    const { logger } = captureLogger();
    const service = createArticlesService({
      db,
      redis: fakeRedisHandle(client, true),
      logger,
    });

    const detail = await service.getPublishedBySlug(sampleRow.slug, 'uz');
    const key = articleSlugCacheKey('uz', sampleRow.slug);

    expect(detail.article.html).toContain('<h2 id="kirish">Kirish</h2>');
    expect(detail.article.toc).toEqual([{ id: 'kirish', text: 'Kirish', level: 2 }]);
    expect(detail.article.readingMinutes).toBe(1);
    expect(detail.related).toHaveLength(1);
    expect(detail.related[0]!.slug).toBe(relatedRow.slug);
    expect(client.ttlExArgs.get(key)).toBe(CACHE_TTL.articles);

    const hitService = createArticlesService({
      db: makeDetailDb(undefined),
      redis: fakeRedisHandle(client, true),
      logger,
    });
    const hit = await hitService.getPublishedBySlug(sampleRow.slug, 'uz');
    expect(hit).toEqual(detail);
  });

  it('falls back to Postgres on detail when Redis hangs or fails, and throws 404 when missing', async () => {
    const client = new FakeRedisClient();
    client.mode = 'hang';
    const { logger } = captureLogger();

    const foundService = createArticlesService({
      db: makeDetailDb(sampleRow, []),
      redis: fakeRedisHandle(client, true),
      logger,
      cacheTimeoutMs: 15,
    });
    const found = await foundService.getPublishedBySlug(sampleRow.slug, 'uz');
    expect(found.article.slug).toBe(sampleRow.slug);

    const missingService = createArticlesService({
      db: makeDetailDb(undefined),
      redis: fakeRedisHandle(client, true),
      logger,
      cacheTimeoutMs: 15,
    });
    await expect(missingService.getPublishedBySlug('missing-slug', 'uz')).rejects.toMatchObject({
      code: 'NOT_FOUND',
      status: 404,
    });
  });
});

describe('public article routes (unit)', () => {
  it('returns 200 on GET /api/articles with validated payload and 422 on invalid query', async () => {
    const client = new FakeRedisClient();
    const cached = {
      items: [
        {
          id: sampleRow.id,
          legacyId: sampleRow.legacyId,
          slug: sampleRow.slug,
          category: sampleRow.category,
          relatedTopicId: sampleRow.relatedTopicId,
          title: 'Основы Конституции',
          summary: 'Основные принципы Конституции Республики Узбекистан.',
          authorName: sampleRow.authorName,
          publishedAt: sampleRow.publishedAt.toISOString(),
          updatedAt: sampleRow.updatedAt.toISOString(),
          readingMinutes: 3,
          contentLocale: 'uz' as const,
        },
      ],
      page: 2,
      size: 10,
      total: 11,
    };
    client.values.set(articleListCacheKey('ru', 'konstitutsiya', 2, 10), JSON.stringify(cached));

    const { app } = buildTestApp({
      redis: fakeRedisHandle(client, true),
      db: { ...fakeDb(), db: makeListDb([]) },
    });

    const ok = await request(app)
      .get('/api/articles?category=konstitutsiya&page=2&size=10')
      .set('Accept-Language', 'ru-RU,ru;q=0.9');
    expect(ok.status).toBe(200);
    expect(articleListResponseSchema.parse(ok.body)).toEqual(cached);

    for (const badQuery of [
      '?category=unknown-cat',
      '?page=0',
      '?page=10001',
      '?page=abc',
      '?size=0',
      '?size=51',
      '?locale=fr',
    ]) {
      const bad = await request(app).get(`/api/articles${badQuery}`);
      expect(bad.status).toBe(422);
      expect(errorBody(bad).error.code).toBe('VALIDATION_ERROR');
    }
  });

  it('returns 200 on GET /api/articles/:slug, 404 on invalid slug, and 422 on invalid locale', async () => {
    const client = new FakeRedisClient();
    const { app } = buildTestApp({
      redis: fakeRedisHandle(client, true),
      db: { ...fakeDb(), db: makeDetailDb(sampleRow, [relatedRow]) },
    });

    const ok = await request(app).get(`/api/articles/${sampleRow.slug}?locale=ru`);
    expect(ok.status).toBe(200);
    expect(articleDetailResponseSchema.parse(ok.body).article.title).toBe('Основы Конституции');

    const badSlug = await request(app).get('/api/articles/Invalid_Slug');
    expect(badSlug.status).toBe(404);
    expect(errorBody(badSlug).error.code).toBe('NOT_FOUND');

    const badLocale = await request(app).get(`/api/articles/${sampleRow.slug}?locale=de`);
    expect(badLocale.status).toBe(422);
    expect(errorBody(badLocale).error.code).toBe('VALIDATION_ERROR');
  });
});
