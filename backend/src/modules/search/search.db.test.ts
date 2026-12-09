import { sql } from 'drizzle-orm';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { insertTopic } from '../../../tests/helpers/db-fixtures.js';
import { FakeRedisClient, fakeRedisHandle } from '../../../tests/helpers/fake-redis.js';
import { errorBody } from '../../../tests/helpers/http.js';
import { buildTestApp } from '../../../tests/helpers/test-app.js';
import { useTestDb } from '../../../tests/setup/db.js';
import { SEARCH_CACHE_TTL_SECONDS, SEARCH_LIMITS } from '../../core/config/constants.js';
import {
  articles,
  cheatsheetItems,
  laws,
  legalTerms,
  questions,
} from '../../core/db/schema/content.js';
import { searchResponseSchema } from './search.schema.js';
import { searchCacheKey } from './search.service.js';

const t = useTestDb();

const FORBIDDEN_KEYS = new Set([
  'correctIndex',
  'options',
  'explanation',
  'acceptedAnswers',
  'displayAnswer',
  'scenarioText',
  'body',
]);

function collectObjectKeys(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.flatMap((item) => collectObjectKeys(item));
  }
  if (value !== null && typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>);
    return entries.flatMap(([key, val]) => [key, ...collectObjectKeys(val)]);
  }
  return [];
}

describe('GET /api/search (postgres)', () => {
  it('installs pg_trgm extension, mhp_normalize function, and all 5 GIN trigram indexes', async () => {
    const extResult = await t.db.execute(
      sql`select extname from pg_extension where extname = 'pg_trgm'`,
    );
    expect(extResult.rows).toHaveLength(1);

    const fnResult = await t.db.execute(
      sql`select proname, provolatile, proparallel from pg_proc where proname = 'mhp_normalize'`,
    );
    expect(fnResult.rows).toEqual([
      { proname: 'mhp_normalize', provolatile: 'i', proparallel: 's' },
    ]);

    const idxResult = await t.db.execute(
      sql`select indexname from pg_indexes where schemaname = 'public' and indexname like '%_search_trgm_idx'`,
    );
    expect(idxResult.rows.map((r) => (r as { indexname: string }).indexname).sort()).toEqual([
      'articles_search_trgm_idx',
      'cheatsheet_items_search_trgm_idx',
      'laws_search_trgm_idx',
      'legal_terms_search_trgm_idx',
      'questions_search_trgm_idx',
    ]);
  });

  it('returns empty arrays when no rows match', async () => {
    const { app } = buildTestApp({ db: t.handle });
    const res = await request(app).get('/api/search?q=mehnat');
    expect(res.status).toBe(200);
    expect(searchResponseSchema.parse(res.body)).toEqual({
      questions: [],
      cheatsheet: [],
      laws: [],
      articles: [],
      terms: [],
    });
  });

  it('searches across all 5 tables with limits 5/4/4/3/4, excludes non-practice/inactive/draft/deleted/explanation-only, strips answer keys, and caches in Redis', async () => {
    const topic = await insertTopic(t.db, { id: 'mehnat', sort: 1 });

    for (let i = 1; i <= 6; i += 1) {
      await t.db.insert(questions).values({
        id: `q_prac_${i}`,
        topicId: topic.id,
        type: 'mcq',
        bank: 'practice',
        text: { uz: `Mehnat huquqi savoli ${i}`, ru: `Трудовое право вопрос ${i}` },
        options: [{ uz: 'A' }, { uz: 'B' }, { uz: 'C' }, { uz: 'D' }],
        correctIndex: 1,
        explanation: { uz: 'Izoh' },
        isActive: true,
      });
    }

    await t.db.insert(questions).values([
      {
        id: 'q_cert_y1',
        topicId: topic.id,
        type: 'mcq',
        bank: 'cert_y1',
        text: { uz: 'Mehnat sertifikat Y1' },
        options: [{ uz: 'A' }, { uz: 'B' }, { uz: 'C' }, { uz: 'D' }],
        correctIndex: 0,
        isActive: true,
      },
      {
        id: 'q_legal_en',
        topicId: topic.id,
        type: 'mcq',
        bank: 'legal_en',
        text: { uz: 'Mehnat legal english' },
        options: [{ uz: 'A' }, { uz: 'B' }, { uz: 'C' }, { uz: 'D' }],
        correctIndex: 0,
        isActive: true,
      },
      {
        id: 'q_inactive',
        topicId: topic.id,
        type: 'mcq',
        bank: 'practice',
        text: { uz: 'Mehnat nofaol savol' },
        options: [{ uz: 'A' }, { uz: 'B' }, { uz: 'C' }, { uz: 'D' }],
        correctIndex: 0,
        isActive: false,
      },
      {
        id: 'q_deleted',
        topicId: topic.id,
        type: 'mcq',
        bank: 'practice',
        text: { uz: 'Mehnat ochirilgan savol' },
        options: [{ uz: 'A' }, { uz: 'B' }, { uz: 'C' }, { uz: 'D' }],
        correctIndex: 0,
        isActive: true,
        deletedAt: new Date(),
      },
      {
        id: 'q_explanation_only',
        topicId: topic.id,
        type: 'open',
        bank: 'practice',
        text: { uz: 'Umumiy savol matni' },
        acceptedAnswers: ['mehnat kodeksi'],
        displayAnswer: { uz: 'Mehnat kodeksi' },
        explanation: { uz: 'Mehnat kodeksi asosida' },
        isActive: true,
      },
      {
        id: 'q_no_topic',
        topicId: null,
        type: 'mcq',
        bank: 'practice',
        text: { uz: 'Mehnat mavzusiz savol' },
        options: [{ uz: 'A' }, { uz: 'B' }, { uz: 'C' }, { uz: 'D' }],
        correctIndex: 0,
        isActive: true,
      },
    ]);

    for (let i = 1; i <= 5; i += 1) {
      await t.db.insert(cheatsheetItems).values({
        position: i,
        topic: { uz: 'Mehnat' },
        metric: { uz: `Ko'rsatkich ${i}` },
        rule: { uz: `${20 + i} kun` },
      });
      await t.db.insert(laws).values({
        position: i,
        number: `Q-${i}`,
        title: { uz: `Mehnat qonuni ${i}` },
        url: `https://lex.uz/docs/${i}`,
      });
      await t.db.insert(legalTerms).values({
        id: `term_${i}`,
        en: `Labor term ${i}`,
        translation: { uz: `Mehnat atamasi ${i}` },
        category: 'labor',
        position: i,
      });
    }

    for (let i = 1; i <= 4; i += 1) {
      await t.db.insert(articles).values({
        slug: `mehnat-maqola-${i}`,
        category: 'mehnat-huquqi',
        title: { uz: `Mehnat maqolasi ${i}` },
        summary: { uz: `Qisqa mazmun ${i}` },
        body: { uz: `Matn ${i}` },
        authorName: 'Nodirbek Jalilov',
        status: 'published',
        publishedAt: new Date(`2026-01-0${i}T00:00:00.000Z`),
      });
    }

    await t.db.insert(articles).values([
      {
        slug: 'mehnat-draft',
        category: 'mehnat-huquqi',
        title: { uz: 'Mehnat qoralama maqola' },
        summary: { uz: 'Qoralama' },
        body: { uz: 'Matn' },
        authorName: 'Nodirbek Jalilov',
        status: 'draft',
        publishedAt: null,
      },
      {
        slug: 'mehnat-deleted',
        category: 'mehnat-huquqi',
        title: { uz: 'Mehnat ochirilgan maqola' },
        summary: { uz: 'Ochirildi' },
        body: { uz: 'Matn' },
        authorName: 'Nodirbek Jalilov',
        status: 'published',
        publishedAt: new Date('2026-02-01T00:00:00.000Z'),
        deletedAt: new Date('2026-02-02T00:00:00.000Z'),
      },
    ]);

    const redisClient = new FakeRedisClient();
    const { app } = buildTestApp({
      db: t.handle,
      redis: fakeRedisHandle(redisClient, true),
    });

    const res = await request(app).get('/api/search?q=mehnat');
    expect(res.status).toBe(200);
    const parsed = searchResponseSchema.parse(res.body);

    expect(parsed.questions).toHaveLength(SEARCH_LIMITS.questions);
    expect(parsed.cheatsheet).toHaveLength(SEARCH_LIMITS.cheatsheet);
    expect(parsed.laws).toHaveLength(SEARCH_LIMITS.laws);
    expect(parsed.articles).toHaveLength(SEARCH_LIMITS.articles);
    expect(parsed.terms).toHaveLength(SEARCH_LIMITS.terms);

    expect(parsed.questions.map((q) => q.id)).toEqual([
      'q_prac_1',
      'q_prac_2',
      'q_prac_3',
      'q_prac_4',
      'q_prac_5',
    ]);
    expect(parsed.questions[0]?.link).toBe('/testlar/mehnat');
    expect(parsed.cheatsheet[0]?.link).toBe('/shpargalka#cs-1');
    expect(parsed.laws[0]?.link).toBe('/maslahat#law-1');
    expect(parsed.articles.map((a) => a.slug)).toEqual([
      'mehnat-maqola-4',
      'mehnat-maqola-3',
      'mehnat-maqola-2',
    ]);
    expect(parsed.articles[0]?.link).toBe('/maqolalar/mehnat-maqola-4');
    expect(parsed.terms[0]?.link).toBe('/legal-english#term_1');

    const keys = collectObjectKeys(res.body);
    for (const key of keys) {
      expect(FORBIDDEN_KEYS.has(key)).toBe(false);
    }

    const cacheKey = searchCacheKey('uz', 'mehnat');
    expect(redisClient.ttlExArgs.get(cacheKey)).toBe(SEARCH_CACHE_TTL_SECONDS);

    // Second request serves from Redis cache
    await t.db.delete(questions);
    const cachedRes = await request(app).get('/api/search?q=MEHNAT');
    expect(cachedRes.status).toBe(200);
    expect(cachedRes.body).toEqual(res.body);
    expect(redisClient.calls).toContain(`get:${cacheKey}`);

    // Locale selection returns ru text
    const ruRes = await request(app).get('/api/search?q=mehnat&locale=ru');
    expect(ruRes.status).toBe(200);
    const ruParsed = searchResponseSchema.parse(ruRes.body);
    expect(ruParsed.questions).toHaveLength(0); // questions table was deleted above, verify articles/cheatsheet
    expect(ruParsed.articles[0]?.title).toBe('Mehnat maqolasi 4'); // fallback to uz when ru absent
  });

  it('folds all apostrophe variants across query and stored text', async () => {
    const topic = await insertTopic(t.db, { id: 'konstitutsiya', sort: 1 });
    await t.db.insert(questions).values([
      {
        id: 'q_ap_1',
        topicId: topic.id,
        type: 'mcq',
        bank: 'practice',
        text: { uz: 'O\u02bbzbekiston Konstitutsiyasi' },
        options: [{ uz: 'A' }, { uz: 'B' }, { uz: 'C' }, { uz: 'D' }],
        correctIndex: 0,
        isActive: true,
      },
      {
        id: 'q_ap_2',
        topicId: topic.id,
        type: 'mcq',
        bank: 'practice',
        text: { uz: 'O\u02bczbekiston qonunlari' },
        options: [{ uz: 'A' }, { uz: 'B' }, { uz: 'C' }, { uz: 'D' }],
        correctIndex: 0,
        isActive: true,
      },
      {
        id: 'q_ap_3',
        topicId: topic.id,
        type: 'mcq',
        bank: 'practice',
        text: { uz: 'O\u2018zbekiston huquqi' },
        options: [{ uz: 'A' }, { uz: 'B' }, { uz: 'C' }, { uz: 'D' }],
        correctIndex: 0,
        isActive: true,
      },
      {
        id: 'q_ap_4',
        topicId: topic.id,
        type: 'mcq',
        bank: 'practice',
        text: { uz: 'O\u2019zbekiston fuqaroligi' },
        options: [{ uz: 'A' }, { uz: 'B' }, { uz: 'C' }, { uz: 'D' }],
        correctIndex: 0,
        isActive: true,
      },
      {
        id: 'q_ap_5',
        topicId: topic.id,
        type: 'mcq',
        bank: 'practice',
        text: { uz: 'O`zbekiston davlati' },
        options: [{ uz: 'A' }, { uz: 'B' }, { uz: 'C' }, { uz: 'D' }],
        correctIndex: 0,
        isActive: true,
      },
    ]);

    const { app } = buildTestApp({ db: t.handle });

    for (const q of ["o'zbekiston", 'o\u02bbzbekiston', 'O\u2018ZBEKISTON', 'o`zbekiston']) {
      const res = await request(app).get(`/api/search?q=${encodeURIComponent(q)}`);
      expect(res.status).toBe(200);
      const parsed = searchResponseSchema.parse(res.body);
      expect(parsed.questions.map((item) => item.id)).toEqual([
        'q_ap_1',
        'q_ap_2',
        'q_ap_3',
        'q_ap_4',
        'q_ap_5',
      ]);
    }
  });

  it('treats % and _ as literal characters in q', async () => {
    const topic = await insertTopic(t.db, { id: 'soliq', sort: 1 });
    await t.db.insert(questions).values([
      {
        id: 'q_pct_match',
        topicId: topic.id,
        type: 'mcq',
        bank: 'practice',
        text: { uz: 'Stavka 100% miqdorida' },
        options: [{ uz: 'A' }, { uz: 'B' }, { uz: 'C' }, { uz: 'D' }],
        correctIndex: 0,
        isActive: true,
      },
      {
        id: 'q_pct_other',
        topicId: topic.id,
        type: 'mcq',
        bank: 'practice',
        text: { uz: 'Stavka 1000 miqdorida' },
        options: [{ uz: 'A' }, { uz: 'B' }, { uz: 'C' }, { uz: 'D' }],
        correctIndex: 0,
        isActive: true,
      },
      {
        id: 'q_und_match',
        topicId: topic.id,
        type: 'mcq',
        bank: 'practice',
        text: { uz: 'Modda art_1 haqida' },
        options: [{ uz: 'A' }, { uz: 'B' }, { uz: 'C' }, { uz: 'D' }],
        correctIndex: 0,
        isActive: true,
      },
      {
        id: 'q_und_other',
        topicId: topic.id,
        type: 'mcq',
        bank: 'practice',
        text: { uz: 'Modda artX1 haqida' },
        options: [{ uz: 'A' }, { uz: 'B' }, { uz: 'C' }, { uz: 'D' }],
        correctIndex: 0,
        isActive: true,
      },
    ]);

    const { app } = buildTestApp({ db: t.handle });

    const pctRes = await request(app).get(`/api/search?q=${encodeURIComponent('100%')}`);
    expect(pctRes.status).toBe(200);
    expect(searchResponseSchema.parse(pctRes.body).questions.map((q) => q.id)).toEqual([
      'q_pct_match',
    ]);

    const undRes = await request(app).get(`/api/search?q=${encodeURIComponent('art_1')}`);
    expect(undRes.status).toBe(200);
    expect(searchResponseSchema.parse(undRes.body).questions.map((q) => q.id)).toEqual([
      'q_und_match',
    ]);

    const invalidRes = await request(app).get('/api/search?q=%25');
    expect(invalidRes.status).toBe(422);
    expect(errorBody(invalidRes).error.code).toBe('VALIDATION_ERROR');
  });

  it('matches published articles via body text and falls back to uz locale when translation is missing', async () => {
    const [inserted] = await t.db
      .insert(articles)
      .values({
        slug: 'fuqarolik-sharhi',
        category: 'fuqarolik-huquqi',
        title: { uz: 'Fuqarolik shartnomalari' },
        summary: { uz: 'Shartnoma tuzish' },
        body: {
          uz: 'Ushbu maqolada garov va kafillik batafsil yoritilgan.',
          ru: 'Залог и поручительство.',
        },
        authorName: 'Nodirbek Jalilov',
        status: 'published',
        publishedAt: new Date('2026-01-15T00:00:00.000Z'),
      })
      .returning();

    const { app } = buildTestApp({ db: t.handle });

    const res = await request(app).get('/api/search?q=kafillik&locale=ru');
    expect(res.status).toBe(200);
    const parsed = searchResponseSchema.parse(res.body);
    expect(parsed.articles).toEqual([
      {
        id: inserted!.id,
        slug: 'fuqarolik-sharhi',
        title: 'Fuqarolik shartnomalari',
        summary: 'Shartnoma tuzish',
        link: '/maqolalar/fuqarolik-sharhi',
      },
    ]);
  });
});
