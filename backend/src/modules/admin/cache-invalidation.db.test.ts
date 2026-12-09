import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { buildAdminRig, ORIGIN } from '../../../tests/helpers/admin-content-rig.js';
import {
  insertAttempt,
  insertProCode,
  insertTopic,
  insertUser,
} from '../../../tests/helpers/db-fixtures.js';
import { FakeRedisClient, fakeRedisHandle } from '../../../tests/helpers/fake-redis.js';
import { buildTestApp } from '../../../tests/helpers/test-app.js';
import { useTestDb } from '../../../tests/setup/db.js';
import { signAccessToken } from '../../core/auth/tokens.js';
import {
  articleListCacheKey,
  articleSlugCacheKey,
  CACHE_KEYS,
  CACHE_PREFIXES,
  courseLecturesCacheKey,
  examPoolCacheKey,
  landingCacheKey,
  questionIdsCacheKey,
  searchCacheKey,
} from '../../core/cache/keys.js';
import {
  ACCESS_COOKIE_NAME,
  DEV_JWT_ACCESS_SECRET,
  LEGAL_EN_TOPIC_ID,
  PRO_COIN_PRICE,
} from '../../core/config/constants.js';
import { DUEL_LIVE_STATE_KEY_PREFIX } from '../../core/config/duels.js';
import { LANDING_SLUGS } from '../../core/config/site.js';
import { certificates, userQuestionState } from '../../core/db/schema/activity.js';
import {
  articles,
  landingPages,
  legalTerms,
  questions,
  shopItems,
} from '../../core/db/schema/content.js';
import { revalidationTags } from '../../core/revalidate/tags.js';
import { hashProCode } from '../pro/pro-code.js';

const t = useTestDb();

const DUEL_KEY_1 = `${DUEL_LIVE_STATE_KEY_PREFIX}room-1`;
const DUEL_KEY_2 = `${DUEL_LIVE_STATE_KEY_PREFIX}room-2`;
const DUEL_PAYLOAD_1 = JSON.stringify({ id: 'room-1', status: 'playing', round: 3 });
const DUEL_PAYLOAD_2 = JSON.stringify({ id: 'room-2', status: 'waiting', round: 0 });

const FORBIDDEN_CACHE_KEYS = new Set([
  'coins',
  'proUntil',
  'pro_until',
  'attemptId',
  'guestToken',
  'guestTokenHash',
  'startedAt',
  'expiresAt',
  'finishedAt',
  'answers',
  'selectedIndex',
  'passwordHash',
]);

function assertNoSensitiveKeys(value: unknown, path: string): void {
  if (Array.isArray(value)) {
    value.forEach((item, index) => {
      assertNoSensitiveKeys(item, `${path}[${index}]`);
    });
    return;
  }
  if (typeof value === 'object' && value !== null) {
    for (const [key, nested] of Object.entries(value)) {
      expect(FORBIDDEN_CACHE_KEYS.has(key), `forbidden key ${key} at ${path}`).toBe(false);
      assertNoSensitiveKeys(nested, `${path}.${key}`);
    }
  }
}

async function cookieFor(userId: string, role: 'admin' | 'user'): Promise<string> {
  const token = await signAccessToken(
    { sub: userId, role },
    { secret: DEV_JWT_ACCESS_SECRET, ttlMinutes: 15 },
  );
  return `${ACCESS_COOKIE_NAME}=${token}`;
}

type AdminRig = Awaited<ReturnType<typeof buildAdminRig>>;

async function verifyAdminWrite(
  rig: AdminRig,
  options: {
    method: 'post' | 'patch' | 'put' | 'delete';
    path: string;
    body?: object;
    expectedStatus: number;
    seedInvalidated: readonly string[];
    seedSurviving?: readonly string[];
    expectedTags: readonly string[];
  },
) {
  rig.redis.values.clear();
  rig.revalidator.revalidateTags.mockClear();

  const surviving = [DUEL_KEY_1, DUEL_KEY_2, ...(options.seedSurviving ?? [])];
  for (const key of options.seedInvalidated) {
    rig.redis.values.set(key, '{"cached":true}');
  }
  rig.redis.values.set(DUEL_KEY_1, DUEL_PAYLOAD_1);
  rig.redis.values.set(DUEL_KEY_2, DUEL_PAYLOAD_2);
  for (const key of options.seedSurviving ?? []) {
    rig.redis.values.set(key, '{"keep":true}');
  }

  const agent = request(rig.app);
  const req = agent[options.method](options.path)
    .set('Cookie', rig.adminCookie)
    .set('Origin', ORIGIN);
  const res = options.body ? await req.send(options.body) : await req;
  expect(res.status, `${options.method.toUpperCase()} ${options.path}`).toBe(
    options.expectedStatus,
  );

  for (const key of options.seedInvalidated) {
    expect(rig.redis.values.has(key), `expected ${key} to be invalidated`).toBe(false);
  }
  for (const key of surviving) {
    expect(rig.redis.values.has(key), `expected ${key} to survive`).toBe(true);
  }
  expect(rig.redis.values.get(DUEL_KEY_1)).toBe(DUEL_PAYLOAD_1);
  expect(rig.redis.values.get(DUEL_KEY_2)).toBe(DUEL_PAYLOAD_2);

  expect(rig.revalidator.revalidateTags).toHaveBeenCalledTimes(1);
  expect(rig.revalidator.revalidateTags).toHaveBeenCalledWith(options.expectedTags);

  return res;
}

describe('admin cache invalidation & revalidation (postgres)', () => {
  it('topics writes invalidate topics/course/lectures/videos keys, revalidate tags, and keep duel state', async () => {
    const rig = await buildAdminRig(t.db, t.handle);
    const topicId = 'cache_topic';
    const invalidated = [
      CACHE_KEYS.topicsList,
      courseLecturesCacheKey(topicId),
      CACHE_KEYS.lecturesAll,
      CACHE_KEYS.videosAll,
    ];
    const surviving = [courseLecturesCacheKey('other_topic'), CACHE_KEYS.shopList];
    const tags = revalidationTags('topic');
    expect(tags).toEqual(['topics']);

    await verifyAdminWrite(rig, {
      method: 'post',
      path: '/api/admin/topics',
      body: {
        id: topicId,
        sort: 1,
        icon: 'scale',
        name: { uz: 'Mavzu' },
        description: { uz: 'Tavsif' },
      },
      expectedStatus: 201,
      seedInvalidated: invalidated,
      seedSurviving: surviving,
      expectedTags: tags,
    });

    await verifyAdminWrite(rig, {
      method: 'patch',
      path: `/api/admin/topics/${topicId}`,
      body: { sort: 2 },
      expectedStatus: 200,
      seedInvalidated: invalidated,
      seedSurviving: surviving,
      expectedTags: tags,
    });

    await verifyAdminWrite(rig, {
      method: 'delete',
      path: `/api/admin/topics/${topicId}`,
      expectedStatus: 200,
      seedInvalidated: invalidated,
      seedSurviving: surviving,
      expectedTags: tags,
    });
  });

  it('questions writes invalidate questionIds/examPool/topics keys, revalidate tags, and keep duel state', async () => {
    const rig = await buildAdminRig(t.db, t.handle);
    await insertTopic(t.db, { id: 'mehnat', sort: 1 });

    const invalidated = [
      questionIdsCacheKey('mehnat', 'practice'),
      questionIdsCacheKey('all', 'legal_en'),
      examPoolCacheKey('y1'),
      examPoolCacheKey('y2'),
      CACHE_KEYS.topicsList,
    ];
    const surviving = [articleListCacheKey('uz', undefined, 1, 20), CACHE_KEYS.shopList];
    const tags = revalidationTags('topic');
    expect(tags).toEqual(['topics']);

    await verifyAdminWrite(rig, {
      method: 'post',
      path: '/api/admin/questions',
      body: {
        id: 'p_cache_q1',
        topicId: 'mehnat',
        type: 'mcq',
        bank: 'practice',
        text: { uz: 'Savol?' },
        options: [{ uz: 'A' }, { uz: 'B' }, { uz: 'C' }, { uz: 'D' }],
        correctIndex: 0,
      },
      expectedStatus: 201,
      seedInvalidated: invalidated,
      seedSurviving: surviving,
      expectedTags: tags,
    });

    await verifyAdminWrite(rig, {
      method: 'patch',
      path: '/api/admin/questions/p_cache_q1',
      body: { text: { uz: 'Yangilangan savol?' } },
      expectedStatus: 200,
      seedInvalidated: invalidated,
      seedSurviving: surviving,
      expectedTags: tags,
    });

    await verifyAdminWrite(rig, {
      method: 'post',
      path: '/api/admin/questions/import?dryRun=false',
      body: {
        items: [
          {
            id: 'p_cache_q2',
            topicId: 'mehnat',
            type: 'mcq',
            bank: 'practice',
            text: { uz: 'Import savol?' },
            options: [{ uz: 'A' }, { uz: 'B' }, { uz: 'C' }, { uz: 'D' }],
            correctIndex: 1,
          },
        ],
      },
      expectedStatus: 200,
      seedInvalidated: invalidated,
      seedSurviving: surviving,
      expectedTags: tags,
    });

    rig.redis.values.set(CACHE_KEYS.topicsList, '{"cached":true}');
    rig.revalidator.revalidateTags.mockClear();
    const dryRunRes = await request(rig.app)
      .post('/api/admin/questions/import?dryRun=true')
      .set('Cookie', rig.adminCookie)
      .set('Origin', ORIGIN)
      .send({
        items: [
          {
            id: 'p_cache_q3',
            topicId: 'mehnat',
            type: 'mcq',
            bank: 'practice',
            text: { uz: 'Dry run?' },
            options: [{ uz: 'A' }, { uz: 'B' }, { uz: 'C' }, { uz: 'D' }],
            correctIndex: 0,
          },
        ],
      });
    expect(dryRunRes.status).toBe(200);
    expect(rig.redis.values.has(CACHE_KEYS.topicsList)).toBe(true);
    expect(rig.revalidator.revalidateTags).not.toHaveBeenCalled();

    await verifyAdminWrite(rig, {
      method: 'delete',
      path: '/api/admin/questions/p_cache_q1',
      expectedStatus: 200,
      seedInvalidated: invalidated,
      seedSurviving: surviving,
      expectedTags: tags,
    });
  });

  it('articles writes invalidate list/slug keys, revalidate article/sitemap tags, and keep duel state', async () => {
    const rig = await buildAdminRig(t.db, t.handle);
    await insertTopic(t.db, { id: 'konstitutsiya', sort: 1 });

    const invalidated = [
      articleListCacheKey('uz', undefined, 1, 20),
      articleListCacheKey('ru', 'konstitutsiya', 1, 20),
      articleSlugCacheKey('uz', 'cache-article-1'),
      articleSlugCacheKey('uz', 'cache-article-2'),
    ];
    const surviving = [CACHE_KEYS.topicsList, CACHE_KEYS.lawsAll];

    const createdRes = await verifyAdminWrite(rig, {
      method: 'post',
      path: '/api/admin/articles',
      body: {
        slug: 'cache-article-1',
        category: 'konstitutsiya',
        title: { uz: 'Maqola 1' },
        summary: { uz: 'Qisqacha mazmun' },
        body: { uz: 'Asosiy matn' },
      },
      expectedStatus: 201,
      seedInvalidated: invalidated,
      seedSurviving: surviving,
      expectedTags: revalidationTags('article', { slug: 'cache-article-1' }),
    });
    const articleId = (createdRes.body as { article: { id: string } }).article.id;

    await verifyAdminWrite(rig, {
      method: 'patch',
      path: `/api/admin/articles/${articleId}`,
      body: { title: { uz: 'Maqola 1 tahrir' } },
      expectedStatus: 200,
      seedInvalidated: invalidated,
      seedSurviving: surviving,
      expectedTags: revalidationTags('article', { slug: 'cache-article-1' }),
    });

    const slugChangeTags = revalidationTags('article', {
      slug: 'cache-article-2',
      previousSlug: 'cache-article-1',
    });
    expect(slugChangeTags).toEqual([
      'articles',
      'article:cache-article-2',
      'article:cache-article-1',
      'sitemap',
    ]);
    await verifyAdminWrite(rig, {
      method: 'patch',
      path: `/api/admin/articles/${articleId}`,
      body: { slug: 'cache-article-2' },
      expectedStatus: 200,
      seedInvalidated: invalidated,
      seedSurviving: surviving,
      expectedTags: slugChangeTags,
    });

    await verifyAdminWrite(rig, {
      method: 'post',
      path: `/api/admin/articles/${articleId}/publish`,
      expectedStatus: 200,
      seedInvalidated: invalidated,
      seedSurviving: surviving,
      expectedTags: revalidationTags('article', { slug: 'cache-article-2' }),
    });

    await verifyAdminWrite(rig, {
      method: 'post',
      path: `/api/admin/articles/${articleId}/unpublish`,
      expectedStatus: 200,
      seedInvalidated: invalidated,
      seedSurviving: surviving,
      expectedTags: revalidationTags('article', { slug: 'cache-article-2' }),
    });

    await verifyAdminWrite(rig, {
      method: 'delete',
      path: `/api/admin/articles/${articleId}`,
      expectedStatus: 200,
      seedInvalidated: invalidated,
      seedSurviving: surviving,
      expectedTags: revalidationTags('article', { slug: 'cache-article-2' }),
    });
  });

  it('videos, lectures, cheatsheet, laws writes invalidate exact keys and revalidate tags', async () => {
    const rig = await buildAdminRig(t.db, t.handle);
    await insertTopic(t.db, { id: 'mehnat', sort: 1 });
    await insertTopic(t.db, { id: 'oila', sort: 2 });

    // Videos
    const video1 = await verifyAdminWrite(rig, {
      method: 'post',
      path: '/api/admin/videos',
      body: { title: { uz: 'Video 1' }, topicId: 'mehnat', url: 'https://youtu.be/dQw4w9WgXcQ' },
      expectedStatus: 201,
      seedInvalidated: [CACHE_KEYS.videosAll],
      seedSurviving: [CACHE_KEYS.lecturesAll],
      expectedTags: revalidationTags('video'),
    });
    const videoId1 = (video1.body as { item: { id: string } }).item.id;
    const video2 = await verifyAdminWrite(rig, {
      method: 'post',
      path: '/api/admin/videos',
      body: { title: { uz: 'Video 2' }, url: 'https://youtu.be/aaaaaaaaaaa' },
      expectedStatus: 201,
      seedInvalidated: [CACHE_KEYS.videosAll],
      expectedTags: revalidationTags('video'),
    });
    const videoId2 = (video2.body as { item: { id: string } }).item.id;
    await verifyAdminWrite(rig, {
      method: 'patch',
      path: `/api/admin/videos/${videoId1}`,
      body: { title: { uz: 'Video 1+' } },
      expectedStatus: 200,
      seedInvalidated: [CACHE_KEYS.videosAll],
      expectedTags: revalidationTags('video'),
    });
    await verifyAdminWrite(rig, {
      method: 'post',
      path: '/api/admin/videos/reorder',
      body: { ids: [videoId2, videoId1] },
      expectedStatus: 200,
      seedInvalidated: [CACHE_KEYS.videosAll],
      expectedTags: revalidationTags('video'),
    });
    await verifyAdminWrite(rig, {
      method: 'delete',
      path: `/api/admin/videos/${videoId1}`,
      expectedStatus: 200,
      seedInvalidated: [CACHE_KEYS.videosAll],
      expectedTags: revalidationTags('video'),
    });

    // Lectures
    const lectureInvalidated = [
      CACHE_KEYS.lecturesAll,
      courseLecturesCacheKey('mehnat'),
      courseLecturesCacheKey('oila'),
    ];
    const lecture1 = await verifyAdminWrite(rig, {
      method: 'post',
      path: '/api/admin/lectures',
      body: { topicId: 'mehnat', heading: { uz: 'M1' }, body: { uz: 'Matn 1' } },
      expectedStatus: 201,
      seedInvalidated: lectureInvalidated,
      seedSurviving: [CACHE_KEYS.videosAll],
      expectedTags: revalidationTags('lecture'),
    });
    const lectureId1 = (lecture1.body as { lecture: { id: string } }).lecture.id;
    const lecture2 = await verifyAdminWrite(rig, {
      method: 'post',
      path: '/api/admin/lectures',
      body: { topicId: 'mehnat', heading: { uz: 'M2' }, body: { uz: 'Matn 2' } },
      expectedStatus: 201,
      seedInvalidated: lectureInvalidated,
      expectedTags: revalidationTags('lecture'),
    });
    const lectureId2 = (lecture2.body as { lecture: { id: string } }).lecture.id;
    await verifyAdminWrite(rig, {
      method: 'patch',
      path: `/api/admin/lectures/${lectureId1}`,
      body: { heading: { uz: 'M1+' } },
      expectedStatus: 200,
      seedInvalidated: lectureInvalidated,
      expectedTags: revalidationTags('lecture'),
    });
    await verifyAdminWrite(rig, {
      method: 'post',
      path: '/api/admin/lectures/reorder',
      body: { topicId: 'mehnat', ids: [lectureId2, lectureId1] },
      expectedStatus: 200,
      seedInvalidated: lectureInvalidated,
      expectedTags: revalidationTags('lecture'),
    });
    await verifyAdminWrite(rig, {
      method: 'delete',
      path: `/api/admin/lectures/${lectureId1}`,
      expectedStatus: 200,
      seedInvalidated: lectureInvalidated,
      expectedTags: revalidationTags('lecture'),
    });

    // Cheatsheet
    const cs1 = await verifyAdminWrite(rig, {
      method: 'post',
      path: '/api/admin/cheatsheet',
      body: { topic: { uz: 'T1' }, metric: { uz: '10 kun' }, rule: { uz: 'Qoida 1' } },
      expectedStatus: 201,
      seedInvalidated: [CACHE_KEYS.cheatsheetAll],
      seedSurviving: [CACHE_KEYS.lawsAll],
      expectedTags: revalidationTags('cheatsheet'),
    });
    const csId1 = (cs1.body as { item: { id: string } }).item.id;
    const cs2 = await verifyAdminWrite(rig, {
      method: 'post',
      path: '/api/admin/cheatsheet',
      body: { topic: { uz: 'T2' }, metric: { uz: '20 kun' }, rule: { uz: 'Qoida 2' } },
      expectedStatus: 201,
      seedInvalidated: [CACHE_KEYS.cheatsheetAll],
      expectedTags: revalidationTags('cheatsheet'),
    });
    const csId2 = (cs2.body as { item: { id: string } }).item.id;
    await verifyAdminWrite(rig, {
      method: 'patch',
      path: `/api/admin/cheatsheet/${csId1}`,
      body: { metric: { uz: '15 kun' } },
      expectedStatus: 200,
      seedInvalidated: [CACHE_KEYS.cheatsheetAll],
      expectedTags: revalidationTags('cheatsheet'),
    });
    await verifyAdminWrite(rig, {
      method: 'post',
      path: '/api/admin/cheatsheet/reorder',
      body: { ids: [csId2, csId1] },
      expectedStatus: 200,
      seedInvalidated: [CACHE_KEYS.cheatsheetAll],
      expectedTags: revalidationTags('cheatsheet'),
    });
    await verifyAdminWrite(rig, {
      method: 'delete',
      path: `/api/admin/cheatsheet/${csId1}`,
      expectedStatus: 200,
      seedInvalidated: [CACHE_KEYS.cheatsheetAll],
      expectedTags: revalidationTags('cheatsheet'),
    });

    // Laws
    const law1 = await verifyAdminWrite(rig, {
      method: 'post',
      path: '/api/admin/laws',
      body: { number: 'ORQ-1', title: { uz: 'Qonun 1' }, url: 'https://lex.uz/docs/1' },
      expectedStatus: 201,
      seedInvalidated: [CACHE_KEYS.lawsAll],
      seedSurviving: [CACHE_KEYS.cheatsheetAll],
      expectedTags: revalidationTags('laws'),
    });
    const lawId1 = (law1.body as { item: { id: string } }).item.id;
    const law2 = await verifyAdminWrite(rig, {
      method: 'post',
      path: '/api/admin/laws',
      body: { number: 'ORQ-2', title: { uz: 'Qonun 2' }, url: 'https://lex.uz/docs/2' },
      expectedStatus: 201,
      seedInvalidated: [CACHE_KEYS.lawsAll],
      expectedTags: revalidationTags('laws'),
    });
    const lawId2 = (law2.body as { item: { id: string } }).item.id;
    await verifyAdminWrite(rig, {
      method: 'patch',
      path: `/api/admin/laws/${lawId1}`,
      body: { number: 'ORQ-1A' },
      expectedStatus: 200,
      seedInvalidated: [CACHE_KEYS.lawsAll],
      expectedTags: revalidationTags('laws'),
    });
    await verifyAdminWrite(rig, {
      method: 'post',
      path: '/api/admin/laws/reorder',
      body: { ids: [lawId2, lawId1] },
      expectedStatus: 200,
      seedInvalidated: [CACHE_KEYS.lawsAll],
      expectedTags: revalidationTags('laws'),
    });
    await verifyAdminWrite(rig, {
      method: 'delete',
      path: `/api/admin/laws/${lawId1}`,
      expectedStatus: 200,
      seedInvalidated: [CACHE_KEYS.lawsAll],
      expectedTags: revalidationTags('laws'),
    });
  });

  it('legal terms, collocations, consulting, shop, landing, ticker writes invalidate exact keys and revalidate tags', async () => {
    const rig = await buildAdminRig(t.db, t.handle);
    await insertTopic(t.db, { id: LEGAL_EN_TOPIC_ID, sort: 1 });
    const seedTermIds = ['contract', 'tort', 'lien', 'bail'];
    await t.db.insert(legalTerms).values(
      seedTermIds.map((id, index) => ({
        id,
        en: id,
        translation: { uz: `${id} uz` },
        category: 'civil',
        example: null,
        position: index + 1,
      })),
    );

    // Legal terms
    const termInvalidated = [CACHE_KEYS.legalEnglishAll, questionIdsCacheKey('all', 'legal_en')];
    const termSurviving = [questionIdsCacheKey('mehnat', 'practice')];
    const termCreated = await verifyAdminWrite(rig, {
      method: 'post',
      path: '/api/admin/legal-english/terms',
      body: {
        en: 'Statute of Frauds',
        translation: { uz: 'Firibgarlik nizomi' },
        category: 'civil',
      },
      expectedStatus: 201,
      seedInvalidated: termInvalidated,
      seedSurviving: termSurviving,
      expectedTags: revalidationTags('legalTerm'),
    });
    const termId = (termCreated.body as { item: { id: string } }).item.id;
    await verifyAdminWrite(rig, {
      method: 'patch',
      path: `/api/admin/legal-english/terms/${termId}`,
      body: { category: 'contract' },
      expectedStatus: 200,
      seedInvalidated: termInvalidated,
      seedSurviving: termSurviving,
      expectedTags: revalidationTags('legalTerm'),
    });
    await verifyAdminWrite(rig, {
      method: 'post',
      path: '/api/admin/legal-english/terms/reorder',
      body: { ids: [termId, ...seedTermIds] },
      expectedStatus: 200,
      seedInvalidated: termInvalidated,
      seedSurviving: termSurviving,
      expectedTags: revalidationTags('legalTerm'),
    });
    await verifyAdminWrite(rig, {
      method: 'delete',
      path: `/api/admin/legal-english/terms/${termId}`,
      expectedStatus: 200,
      seedInvalidated: termInvalidated,
      seedSurviving: termSurviving,
      expectedTags: revalidationTags('legalTerm'),
    });

    // Collocations
    const coll1 = await verifyAdminWrite(rig, {
      method: 'post',
      path: '/api/admin/legal-english/collocations',
      body: { phrase: 'enter into contract', meaning: { uz: 'shartnoma tuzmoq' } },
      expectedStatus: 201,
      seedInvalidated: [CACHE_KEYS.legalEnglishAll],
      seedSurviving: [questionIdsCacheKey('all', 'legal_en')],
      expectedTags: revalidationTags('collocation'),
    });
    const collId1 = (coll1.body as { item: { id: string } }).item.id;
    const coll2 = await verifyAdminWrite(rig, {
      method: 'post',
      path: '/api/admin/legal-english/collocations',
      body: { phrase: 'breach of duty', meaning: { uz: 'majburiyatni buzish' } },
      expectedStatus: 201,
      seedInvalidated: [CACHE_KEYS.legalEnglishAll],
      expectedTags: revalidationTags('collocation'),
    });
    const collId2 = (coll2.body as { item: { id: string } }).item.id;
    await verifyAdminWrite(rig, {
      method: 'patch',
      path: `/api/admin/legal-english/collocations/${collId1}`,
      body: { phrase: 'enter into a contract' },
      expectedStatus: 200,
      seedInvalidated: [CACHE_KEYS.legalEnglishAll],
      expectedTags: revalidationTags('collocation'),
    });
    await verifyAdminWrite(rig, {
      method: 'post',
      path: '/api/admin/legal-english/collocations/reorder',
      body: { ids: [collId2, collId1] },
      expectedStatus: 200,
      seedInvalidated: [CACHE_KEYS.legalEnglishAll],
      expectedTags: revalidationTags('collocation'),
    });
    await verifyAdminWrite(rig, {
      method: 'delete',
      path: `/api/admin/legal-english/collocations/${collId1}`,
      expectedStatus: 200,
      seedInvalidated: [CACHE_KEYS.legalEnglishAll],
      expectedTags: revalidationTags('collocation'),
    });

    // Consulting cases
    const case1 = await verifyAdminWrite(rig, {
      method: 'post',
      path: '/api/admin/consulting',
      body: {
        badge: { uz: 'Mehnat' },
        title: { uz: 'Ishdan boʻshatish' },
        solution: { uz: 'Yechim 1' },
      },
      expectedStatus: 201,
      seedInvalidated: [CACHE_KEYS.consultingAll],
      seedSurviving: [CACHE_KEYS.lawsAll],
      expectedTags: revalidationTags('case'),
    });
    const caseId1 = (case1.body as { item: { id: string } }).item.id;
    const case2 = await verifyAdminWrite(rig, {
      method: 'post',
      path: '/api/admin/consulting',
      body: {
        badge: { uz: 'Fuqarolik' },
        title: { uz: 'Qarz undirish' },
        solution: { uz: 'Yechim 2' },
      },
      expectedStatus: 201,
      seedInvalidated: [CACHE_KEYS.consultingAll],
      expectedTags: revalidationTags('case'),
    });
    const caseId2 = (case2.body as { item: { id: string } }).item.id;
    await verifyAdminWrite(rig, {
      method: 'patch',
      path: `/api/admin/consulting/${caseId1}`,
      body: { title: { uz: 'Ishdan boʻshatish tahlili' } },
      expectedStatus: 200,
      seedInvalidated: [CACHE_KEYS.consultingAll],
      expectedTags: revalidationTags('case'),
    });
    await verifyAdminWrite(rig, {
      method: 'post',
      path: '/api/admin/consulting/reorder',
      body: { ids: [caseId2, caseId1] },
      expectedStatus: 200,
      seedInvalidated: [CACHE_KEYS.consultingAll],
      expectedTags: revalidationTags('case'),
    });
    await verifyAdminWrite(rig, {
      method: 'delete',
      path: `/api/admin/consulting/${caseId1}`,
      expectedStatus: 200,
      seedInvalidated: [CACHE_KEYS.consultingAll],
      expectedTags: revalidationTags('case'),
    });

    // Shop
    await t.db.insert(shopItems).values(
      ['shop_a', 'shop_b'].map((id, index) => ({
        id,
        category: 'audio',
        title: { uz: `Mahsulot ${id}` },
        description: { uz: 'Tavsif' },
        priceUzs: 15_000,
        position: index + 1,
      })),
    );
    await verifyAdminWrite(rig, {
      method: 'patch',
      path: '/api/admin/shop/shop_a',
      body: { priceUzs: 20_000 },
      expectedStatus: 200,
      seedInvalidated: [CACHE_KEYS.shopList],
      seedSurviving: [CACHE_KEYS.topicsList],
      expectedTags: revalidationTags('shop'),
    });
    await verifyAdminWrite(rig, {
      method: 'post',
      path: '/api/admin/shop/reorder',
      body: { ids: ['shop_b', 'shop_a'] },
      expectedStatus: 200,
      seedInvalidated: [CACHE_KEYS.shopList],
      expectedTags: revalidationTags('shop'),
    });

    // Landing
    await t.db.insert(landingPages).values(
      LANDING_SLUGS.map((slug) => ({
        slug,
        title: { uz: `Title ${slug}` },
        description: { uz: 'Desc' },
        keywords: { uz: 'kw' },
        pill: { uz: 'pill' },
        h1: { uz: 'H1' },
        lead: { uz: 'Lead' },
        blocks: [{ heading: { uz: 'B' }, body: { uz: 'Body' } }],
      })),
    );
    const targetSlug = LANDING_SLUGS[0];
    const otherSlug = LANDING_SLUGS[1];
    await verifyAdminWrite(rig, {
      method: 'patch',
      path: `/api/admin/landing-pages/${targetSlug}`,
      body: { h1: { uz: 'Yangi H1' } },
      expectedStatus: 200,
      seedInvalidated: [landingCacheKey(targetSlug), CACHE_KEYS.landingList],
      seedSurviving: [landingCacheKey(otherSlug)],
      expectedTags: revalidationTags('landing', { slug: targetSlug }),
    });

    // Ticker
    await verifyAdminWrite(rig, {
      method: 'put',
      path: '/api/admin/ticker',
      body: { lines: [{ text: { uz: 'Yangilik 1' }, url: 'https://t.me/myhuquqpro' }] },
      expectedStatus: 200,
      seedInvalidated: [CACHE_KEYS.siteTicker],
      seedSurviving: [CACHE_KEYS.landingList],
      expectedTags: revalidationTags('ticker'),
    });
    await verifyAdminWrite(rig, {
      method: 'post',
      path: '/api/admin/ticker/reset',
      expectedStatus: 200,
      seedInvalidated: [CACHE_KEYS.siteTicker],
      seedSurviving: [CACHE_KEYS.landingList],
      expectedTags: revalidationTags('ticker'),
    });
  });

  it('cached payloads never contain coins/proUntil/attempt state, and non-cached routes write zero cache entries', async () => {
    const admin = await insertUser(t.db, { email: 'admin@myhuquqpro.uz', role: 'admin' });
    const user = await insertUser(t.db, {
      email: 'user@myhuquqpro.uz',
      role: 'user',
      coins: PRO_COIN_PRICE + 500,
      proUntil: new Date('2027-01-01T00:00:00.000Z'),
      xp: 120,
      attemptsCount: 2,
      bestPercent: 80,
    });
    const adminCookie = await cookieFor(admin.id, 'admin');
    const userCookie = await cookieFor(user.id, 'user');

    await insertTopic(t.db, { id: 'mehnat', sort: 1 });
    await t.db.insert(questions).values({
      id: 'p_mehnat_1',
      topicId: 'mehnat',
      type: 'mcq',
      bank: 'practice',
      text: { uz: 'Mehnat shartnomasi savoli?' },
      options: [{ uz: 'A' }, { uz: 'B' }, { uz: 'C' }, { uz: 'D' }],
      correctIndex: 0,
      isActive: true,
    });
    await t.db.insert(userQuestionState).values({
      userId: user.id,
      questionId: 'p_mehnat_1',
      savedAt: new Date('2026-06-01T10:00:00.000Z'),
    });
    await t.db.insert(articles).values({
      slug: 'mehnat-article',
      category: 'mehnat',
      relatedTopicId: 'mehnat',
      title: { uz: 'Mehnat huquqi' },
      summary: { uz: 'Qisqa izoh' },
      body: { uz: 'Maqola matni' },
      authorName: 'Nodirbek Jalilov',
      status: 'published',
      publishedAt: new Date('2026-06-01T10:00:00.000Z'),
      readingMinutes: 1,
      createdBy: admin.id,
    });
    await t.db.insert(shopItems).values({
      id: 'shop_1',
      category: 'audio',
      title: { uz: 'Audio dars' },
      description: { uz: 'Tavsif' },
      priceUzs: 10_000,
      position: 1,
    });
    await t.db.insert(landingPages).values({
      slug: LANDING_SLUGS[0],
      title: { uz: 'Landing' },
      description: { uz: 'Desc' },
      keywords: { uz: 'kw' },
      pill: { uz: 'pill' },
      h1: { uz: 'H1' },
      lead: { uz: 'Lead' },
      blocks: [{ heading: { uz: 'H' }, body: { uz: 'B' } }],
    });
    const certAttempt = await insertAttempt(t.db, {
      userId: user.id,
      kind: 'course_s3',
      topicId: 'mehnat',
      status: 'finished',
      percent: 95,
    });
    await t.db.insert(certificates).values({
      userId: user.id,
      topicId: 'mehnat',
      attemptId: certAttempt.id,
      publicCode: 'MHP-2345-ABCD',
      holderName: user.name,
      percent: 95,
    });
    const rawProCode = 'MHP-TEST-CODE-1234';
    await insertProCode(t.db, {
      codeHash: hashProCode(rawProCode),
      codeHint: '1234',
      durationDays: 30,
      maxUses: 1,
    });

    const redis = new FakeRedisClient();
    const revalidator = { revalidateTags: vi.fn().mockResolvedValue(undefined) };
    const { app } = buildTestApp({
      db: t.handle,
      redis: fakeRedisHandle(redis, true),
      revalidator,
    });

    // 1. Exercise all public cached reads (including authenticated leaderboard/course)
    const cachedReads = [
      request(app).get('/api/topics'),
      request(app).get('/api/course/mehnat').set('Cookie', userCookie),
      request(app).get('/api/leaderboard').set('Cookie', userCookie),
      request(app).get('/api/articles'),
      request(app).get('/api/articles/mehnat-article'),
      request(app).get('/api/videos'),
      request(app).get('/api/lectures'),
      request(app).get('/api/cheatsheet'),
      request(app).get('/api/laws'),
      request(app).get('/api/legal-english'),
      request(app).get('/api/consulting'),
      request(app).get('/api/shop'),
      request(app).get('/api/landing'),
      request(app).get(`/api/landing/${LANDING_SLUGS[0]}`),
      request(app).get('/api/ticker'),
      request(app).get('/api/search?q=mehnat'),
    ];
    for (const reqPromise of cachedReads) {
      const res = await reqPromise;
      expect(res.status).toBe(200);
    }

    // Practice attempt caches only the question id pool, never active attempt state
    const practiceCreate = await request(app)
      .post('/api/attempts')
      .set('Cookie', userCookie)
      .send({ kind: 'practice', topicId: 'mehnat' });
    expect(practiceCreate.status).toBe(201);
    const practiceAttemptId = (practiceCreate.body as { id: string }).id;

    expect(redis.values.size).toBeGreaterThanOrEqual(16);
    for (const [key, rawValue] of redis.values.entries()) {
      expect(key.startsWith('mhp:'), `unexpected key ${key}`).toBe(true);
      expect(rawValue).not.toContain(practiceAttemptId);
      const parsed: unknown = JSON.parse(rawValue);
      assertNoSensitiveKeys(parsed, key);
    }

    // Finish the practice attempt first so user can create a fresh notebook attempt below
    expect(
      (
        await request(app)
          .post(`/api/attempts/${practiceAttemptId}/finish`)
          .set('Cookie', userCookie)
      ).status,
    ).toBe(200);

    // 2. Clear cached entries & calls, then hit all non-cached routes and assert ZERO cache writes
    redis.values.clear();
    redis.calls.length = 0;

    expect((await request(app).get('/api/auth/me').set('Cookie', userCookie)).status).toBe(200);
    expect((await request(app).get('/api/me/results').set('Cookie', userCookie)).status).toBe(200);

    const notebookAttempt = await request(app)
      .post('/api/attempts')
      .set('Cookie', userCookie)
      .send({ kind: 'notebook', source: 'saved' });
    expect(notebookAttempt.status).toBe(201);
    const attemptId = (notebookAttempt.body as { id: string }).id;
    expect((await request(app).get('/api/attempts/active').set('Cookie', userCookie)).status).toBe(
      200,
    );
    expect(
      (await request(app).get(`/api/attempts/${attemptId}`).set('Cookie', userCookie)).status,
    ).toBe(200);
    expect(
      (
        await request(app)
          .post(`/api/attempts/${attemptId}/answers`)
          .set('Cookie', userCookie)
          .send({ position: 0, answer: { selectedIndex: 0 } })
      ).status,
    ).toBe(200);
    expect(
      (
        await request(app)
          .post(`/api/attempts/${attemptId}/flag`)
          .set('Cookie', userCookie)
          .send({ position: 0 })
      ).status,
    ).toBe(200);
    expect(
      (await request(app).post(`/api/attempts/${attemptId}/finish`).set('Cookie', userCookie))
        .status,
    ).toBe(200);

    expect(
      (
        await request(app)
          .post('/api/pro/redeem')
          .set('Cookie', userCookie)
          .send({ code: rawProCode })
      ).status,
    ).toBe(200);
    expect(
      (
        await request(app)
          .post('/api/pro/buy-with-coins')
          .set('Cookie', userCookie)
          .send({ requestId: randomUUID() })
      ).status,
    ).toBe(200);

    const duelCreate = await request(app)
      .post('/api/duels')
      .set('Cookie', userCookie)
      .send({ mode: 'link' });
    expect(duelCreate.status).toBe(201);
    const duelSlug = (duelCreate.body as { slug: string }).slug;
    expect(
      (await request(app).get(`/api/duels/${duelSlug}`).set('Cookie', userCookie)).status,
    ).toBe(200);
    expect((await request(app).get('/api/me/duels').set('Cookie', userCookie)).status).toBe(200);

    expect((await request(app).get('/api/certificates/MHP-2345-ABCD')).status).toBe(200);
    expect((await request(app).get('/api/me/certificates').set('Cookie', userCookie)).status).toBe(
      200,
    );

    for (const adminPath of [
      '/api/admin/audit-log',
      '/api/admin/articles',
      '/api/admin/topics',
      '/api/admin/questions',
      '/api/admin/users',
      '/api/admin/pro-codes',
      '/api/admin/shop',
      '/api/admin/landing-pages',
      '/api/admin/ticker',
    ]) {
      expect((await request(app).get(adminPath).set('Cookie', adminCookie)).status).toBe(200);
    }

    expect([...redis.values.keys()]).toEqual([]);
    const nonRateLimitWrites = redis.calls.filter(
      (call) =>
        (call.startsWith('set:') || call.startsWith('eval:')) && !call.startsWith('eval:mhp:rl:'),
    );
    expect(nonRateLimitWrites).toEqual([]);
    for (const counterKey of redis.counters.keys()) {
      expect(counterKey.startsWith('mhp:rl:')).toBe(true);
    }
    expect(CACHE_PREFIXES.questionIds.startsWith('mhp:')).toBe(true);
    expect(searchCacheKey('uz', 'mehnat')).toBe('mhp:search:uz:mehnat');
  });

  it('falls back to Postgres when Redis is down on public reads and practice attempt creation', async () => {
    const user = await insertUser(t.db, { email: 'fallback@myhuquqpro.uz', role: 'user' });
    const userCookie = await cookieFor(user.id, 'user');
    await insertTopic(t.db, { id: 'mehnat', sort: 1 });
    await t.db.insert(questions).values({
      id: 'p_fallback_1',
      topicId: 'mehnat',
      type: 'mcq',
      bank: 'practice',
      text: { uz: 'Fallback savol?' },
      options: [{ uz: 'A' }, { uz: 'B' }, { uz: 'C' }, { uz: 'D' }],
      correctIndex: 0,
      isActive: true,
    });
    await t.db.insert(articles).values({
      slug: 'fallback-article',
      category: 'mehnat',
      relatedTopicId: 'mehnat',
      title: { uz: 'Fallback maqola' },
      summary: { uz: 'Izoh' },
      body: { uz: 'Matn' },
      authorName: 'Nodirbek Jalilov',
      status: 'published',
      publishedAt: new Date('2026-06-01T10:00:00.000Z'),
      readingMinutes: 1,
      createdBy: user.id,
    });
    await t.db.insert(shopItems).values({
      id: 'shop_fb',
      category: 'audio',
      title: { uz: 'Audio' },
      description: { uz: 'Desc' },
      priceUzs: 5_000,
      position: 1,
    });
    await t.db.insert(landingPages).values({
      slug: LANDING_SLUGS[0],
      title: { uz: 'Landing' },
      description: { uz: 'Desc' },
      keywords: { uz: 'kw' },
      pill: { uz: 'pill' },
      h1: { uz: 'H1' },
      lead: { uz: 'Lead' },
      blocks: [{ heading: { uz: 'H' }, body: { uz: 'B' } }],
    });

    // Case A: Redis handle reports unready (Redis down)
    const unreadyRedis = new FakeRedisClient();
    const unreadyApp = buildTestApp({
      db: t.handle,
      redis: fakeRedisHandle(unreadyRedis, false),
    }).app;

    for (const path of [
      '/api/topics',
      '/api/course/mehnat',
      '/api/leaderboard',
      '/api/articles',
      '/api/articles/fallback-article',
      '/api/videos',
      '/api/lectures',
      '/api/cheatsheet',
      '/api/laws',
      '/api/legal-english',
      '/api/consulting',
      '/api/shop',
      '/api/landing',
      `/api/landing/${LANDING_SLUGS[0]}`,
      '/api/ticker',
      '/api/search?q=fallback',
    ]) {
      const res = await request(unreadyApp).get(path);
      expect(res.status, `unready GET ${path}`).toBe(200);
    }

    const attemptUnready = await request(unreadyApp)
      .post('/api/attempts')
      .set('Cookie', userCookie)
      .send({ kind: 'practice', topicId: 'mehnat' });
    expect(attemptUnready.status).toBe(201);
    const unreadyAttemptId = (attemptUnready.body as { id: string }).id;
    expect(
      (
        await request(unreadyApp)
          .post(`/api/attempts/${unreadyAttemptId}/finish`)
          .set('Cookie', userCookie)
      ).status,
    ).toBe(200);

    // Case B: Redis handle is ready, but every Redis command fails
    const failingRedis = new FakeRedisClient();
    failingRedis.mode = 'fail';
    const failingApp = buildTestApp({
      db: t.handle,
      redis: fakeRedisHandle(failingRedis, true),
    }).app;

    for (const path of [
      '/api/topics',
      '/api/course/mehnat',
      '/api/leaderboard',
      '/api/articles',
      '/api/articles/fallback-article',
      '/api/videos',
      '/api/lectures',
      '/api/cheatsheet',
      '/api/laws',
      '/api/legal-english',
      '/api/consulting',
      '/api/shop',
      '/api/landing',
      `/api/landing/${LANDING_SLUGS[0]}`,
      '/api/ticker',
      '/api/search?q=fallback',
    ]) {
      const res = await request(failingApp).get(path);
      expect(res.status, `failing GET ${path}`).toBe(200);
    }

    const attemptFailing = await request(failingApp)
      .post('/api/attempts')
      .set('Cookie', userCookie)
      .send({ kind: 'practice', topicId: 'mehnat' });
    expect(attemptFailing.status).toBe(201);
  });
});
