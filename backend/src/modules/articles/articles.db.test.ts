import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { FakeRedisClient, fakeRedisHandle } from '../../../tests/helpers/fake-redis.js';
import { insertTopic } from '../../../tests/helpers/db-fixtures.js';
import { errorBody } from '../../../tests/helpers/http.js';
import { buildTestApp } from '../../../tests/helpers/test-app.js';
import { useTestDb } from '../../../tests/setup/db.js';
import { ARTICLE_CACHE_TTL_SECONDS } from '../../core/config/articles.js';
import { articles } from '../../core/db/schema/content.js';
import type { NewArticle } from '../../core/db/schema/content.js';
import { articleDetailResponseSchema, articleListResponseSchema } from './articles.schema.js';
import { articleListCacheKey, articleSlugCacheKey } from './articles.service.js';

const t = useTestDb();

async function insertArticle(overrides: Partial<NewArticle> = {}) {
  const slug = overrides.slug ?? `article-${Math.random().toString(36).slice(2, 10)}`;
  const [row] = await t.db
    .insert(articles)
    .values({
      slug,
      category: 'konstitutsiya',
      title: { uz: `Sarlavha ${slug}` },
      summary: { uz: `Qisqacha mazmun ${slug}` },
      body: { uz: `## Kirish\n\nAsosiy matn ${slug}.` },
      authorName: 'Nodirbek Jalilov',
      status: 'published',
      publishedAt: new Date('2026-01-10T00:00:00.000Z'),
      readingMinutes: 2,
      ...overrides,
    })
    .returning();
  return row!;
}

describe('GET /api/articles and GET /api/articles/:slug (postgres)', () => {
  it('returns empty list when no published articles exist', async () => {
    const { app } = buildTestApp({ db: t.handle });
    const res = await request(app).get('/api/articles');
    expect(res.status).toBe(200);
    expect(articleListResponseSchema.parse(res.body)).toEqual({
      items: [],
      page: 1,
      size: 20,
      total: 0,
    });
  });

  it('orders published articles by publishedAt DESC, id DESC, paginates, filters by category, and excludes drafts/deleted', async () => {
    const topic = await insertTopic(t.db, { id: 'konstitutsiya', sort: 1 });
    const sameDate = new Date('2026-02-01T00:00:00.000Z');

    const older = await insertArticle({
      slug: 'older-article',
      category: 'konstitutsiya',
      relatedTopicId: topic.id,
      publishedAt: new Date('2026-01-01T00:00:00.000Z'),
    });
    const tieFirst = await insertArticle({
      id: '0193a6f4-6c2e-7b3a-9c1d-000000000001',
      slug: 'tie-first',
      category: 'konstitutsiya',
      publishedAt: sameDate,
    });
    const tieSecond = await insertArticle({
      id: '0193a6f4-6c2e-7b3a-9c1d-000000000002',
      slug: 'tie-second',
      category: 'konstitutsiya',
      publishedAt: sameDate,
    });
    const otherCategory = await insertArticle({
      slug: 'labor-article',
      category: 'mehnat-huquqi',
      publishedAt: new Date('2026-03-01T00:00:00.000Z'),
    });
    await insertArticle({
      slug: 'draft-article',
      category: 'konstitutsiya',
      status: 'draft',
      publishedAt: null,
    });
    await insertArticle({
      slug: 'deleted-article',
      category: 'konstitutsiya',
      status: 'published',
      publishedAt: new Date('2026-04-01T00:00:00.000Z'),
      deletedAt: new Date('2026-04-02T00:00:00.000Z'),
    });

    const redisClient = new FakeRedisClient();
    const { app } = buildTestApp({
      db: t.handle,
      redis: fakeRedisHandle(redisClient, true),
    });

    const page1 = await request(app).get('/api/articles?page=1&size=2');
    expect(page1.status).toBe(200);
    const parsedPage1 = articleListResponseSchema.parse(page1.body);
    expect(parsedPage1.total).toBe(4);
    expect(parsedPage1.items.map((item) => item.id)).toEqual([otherCategory.id, tieSecond.id]);
    expect(parsedPage1.items[0]).not.toHaveProperty('body');
    expect(parsedPage1.items[0]).not.toHaveProperty('html');

    const page2 = await request(app).get('/api/articles?page=2&size=2');
    expect(page2.status).toBe(200);
    expect(articleListResponseSchema.parse(page2.body).items.map((item) => item.id)).toEqual([
      tieFirst.id,
      older.id,
    ]);

    const filtered = await request(app).get('/api/articles?category=konstitutsiya');
    expect(filtered.status).toBe(200);
    const parsedFiltered = articleListResponseSchema.parse(filtered.body);
    expect(parsedFiltered.total).toBe(3);
    expect(parsedFiltered.items.map((item) => item.id)).toEqual([
      tieSecond.id,
      tieFirst.id,
      older.id,
    ]);

    const cacheKey = articleListCacheKey('uz', 'konstitutsiya', 1, 20);
    expect(redisClient.ttlExArgs.get(cacheKey)).toBe(ARTICLE_CACHE_TTL_SECONDS);

    redisClient.mode = 'fail';
    const fallbackRes = await request(app).get('/api/articles?category=konstitutsiya');
    expect(fallbackRes.status).toBe(200);
    expect(articleListResponseSchema.parse(fallbackRes.body)).toEqual(parsedFiltered);
  });

  it('returns detail with markdown html, toc, up to 3 related in same category, and 404 for draft/deleted', async () => {
    const main = await insertArticle({
      slug: 'main-const-article',
      category: 'konstitutsiya',
      title: { uz: 'Asosiy maqola', ru: 'Главная статья' },
      summary: { uz: 'Asosiy qisqa mazmun', ru: 'Краткое содержание' },
      body: {
        uz: '## Birinchi\n\nMatn.\n\n### Ikkinchi\n\nDavomi.',
        ru: '## Введение\n\nТекст статьи на русском.',
      },
      publishedAt: new Date('2026-03-01T00:00:00.000Z'),
    });

    const rel1 = await insertArticle({
      slug: 'rel-1',
      category: 'konstitutsiya',
      publishedAt: new Date('2026-02-01T00:00:00.000Z'),
    });
    const rel2 = await insertArticle({
      slug: 'rel-2',
      category: 'konstitutsiya',
      publishedAt: new Date('2026-02-02T00:00:00.000Z'),
    });
    const rel3 = await insertArticle({
      slug: 'rel-3',
      category: 'konstitutsiya',
      publishedAt: new Date('2026-02-03T00:00:00.000Z'),
    });
    const rel4 = await insertArticle({
      slug: 'rel-4',
      category: 'konstitutsiya',
      publishedAt: new Date('2026-02-04T00:00:00.000Z'),
    });
    await insertArticle({
      slug: 'other-cat',
      category: 'oila-huquqi',
      publishedAt: new Date('2026-03-05T00:00:00.000Z'),
    });
    await insertArticle({
      slug: 'draft-const',
      category: 'konstitutsiya',
      status: 'draft',
      publishedAt: null,
    });
    await insertArticle({
      slug: 'deleted-const',
      category: 'konstitutsiya',
      status: 'published',
      publishedAt: new Date('2026-03-06T00:00:00.000Z'),
      deletedAt: new Date('2026-03-07T00:00:00.000Z'),
    });

    const redisClient = new FakeRedisClient();
    const { app } = buildTestApp({
      db: t.handle,
      redis: fakeRedisHandle(redisClient, true),
    });

    const resUz = await request(app).get(`/api/articles/${main.slug}`);
    expect(resUz.status).toBe(200);
    const parsedUz = articleDetailResponseSchema.parse(resUz.body);
    expect(parsedUz.article.contentLocale).toBe('uz');
    expect(parsedUz.article.html).toContain('<h2 id="birinchi">Birinchi</h2>');
    expect(parsedUz.article.toc).toEqual([
      { id: 'birinchi', text: 'Birinchi', level: 2 },
      { id: 'ikkinchi', text: 'Ikkinchi', level: 3 },
    ]);
    expect(parsedUz.related.map((item) => item.id)).toEqual([rel4.id, rel3.id, rel2.id]);
    expect(parsedUz.related.some((item) => item.id === main.id || item.id === rel1.id)).toBe(false);
    expect(redisClient.ttlExArgs.get(articleSlugCacheKey('uz', main.slug))).toBe(
      ARTICLE_CACHE_TTL_SECONDS,
    );

    const resRu = await request(app)
      .get(`/api/articles/${main.slug}`)
      .set('Accept-Language', 'ru-RU,uz;q=0.8');
    expect(resRu.status).toBe(200);
    const parsedRu = articleDetailResponseSchema.parse(resRu.body);
    expect(parsedRu.article.contentLocale).toBe('ru');
    expect(parsedRu.article.title).toBe('Главная статья');
    expect(parsedRu.article.html).toContain('<h2 id="vvedeniye">Введение</h2>');

    const resEnFallback = await request(app).get(`/api/articles/${main.slug}?locale=en`);
    expect(resEnFallback.status).toBe(200);
    const parsedEn = articleDetailResponseSchema.parse(resEnFallback.body);
    expect(parsedEn.article.contentLocale).toBe('uz');
    expect(parsedEn.article.title).toBe('Asosiy maqola');

    const listRu = await request(app).get('/api/articles?category=konstitutsiya&locale=ru');
    expect(listRu.status).toBe(200);
    const listRuItems = articleListResponseSchema.parse(listRu.body).items;
    expect(listRuItems.find((item) => item.id === main.id)?.contentLocale).toBe('ru');
    expect(listRuItems.find((item) => item.id === rel4.id)?.contentLocale).toBe('uz');

    const listEn = await request(app).get('/api/articles?category=konstitutsiya&locale=en');
    expect(listEn.status).toBe(200);
    expect(
      articleListResponseSchema.parse(listEn.body).items.find((item) => item.id === main.id)
        ?.contentLocale,
    ).toBe('uz');

    for (const slug of ['draft-const', 'deleted-const', 'unknown-slug', 'Bad_Slug']) {
      const notFoundRes = await request(app).get(`/api/articles/${slug}`);
      expect(notFoundRes.status).toBe(404);
      expect(errorBody(notFoundRes).error.code).toBe('NOT_FOUND');
    }
  });
});
