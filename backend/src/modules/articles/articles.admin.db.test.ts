import { eq } from 'drizzle-orm';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { FakeRedisClient, fakeRedisHandle } from '../../../tests/helpers/fake-redis.js';
import { insertTopic, insertUser } from '../../../tests/helpers/db-fixtures.js';
import { errorBody } from '../../../tests/helpers/http.js';
import { buildTestApp } from '../../../tests/helpers/test-app.js';
import { useTestDb } from '../../../tests/setup/db.js';
import { signAccessToken } from '../../core/auth/tokens.js';
import {
  ARTICLE_LIST_CACHE_PREFIX,
  ARTICLE_SLUG_CACHE_PREFIX,
} from '../../core/config/articles.js';
import {
  ACCESS_COOKIE_NAME,
  DEFAULT_APP_URL,
  DEV_JWT_ACCESS_SECRET,
} from '../../core/config/constants.js';
import { auditLog } from '../../core/db/schema/audit.js';
import {
  adminArticleListResponseSchema,
  adminArticleResponseSchema,
  adminDeleteArticleResponseSchema,
} from './articles.schema.js';

const t = useTestDb();

async function signAdminCookie(userId: string) {
  const token = await signAccessToken(
    { sub: userId, role: 'admin' },
    { secret: DEV_JWT_ACCESS_SECRET, ttlMinutes: 15 },
  );
  return `${ACCESS_COOKIE_NAME}=${token}`;
}

describe('admin article endpoints (postgres)', () => {
  it('supports create, search/filter, update, publish/unpublish, slug lock, delete, audit log, cache clear, and revalidation', async () => {
    const admin = await insertUser(t.db, { email: 'admin@myhuquqpro.uz', role: 'admin' });
    await insertTopic(t.db, { id: 'konstitutsiya', sort: 1 });
    await insertTopic(t.db, { id: 'mehnat', sort: 2 });
    const cookie = await signAdminCookie(admin.id);

    const redisClient = new FakeRedisClient();
    const revalidator = { revalidateTags: vi.fn().mockResolvedValue(undefined) };
    let currentTime = new Date('2026-04-01T10:00:00.000Z');

    const { app } = buildTestApp({
      db: t.handle,
      redis: fakeRedisHandle(redisClient, true),
      revalidator,
      now: () => currentTime,
    });

    redisClient.values.set(`${ARTICLE_LIST_CACHE_PREFIX}uz:all:1:20`, '{}');
    redisClient.values.set(`${ARTICLE_SLUG_CACHE_PREFIX}uz:draft-slug`, '{}');

    const createRes = await request(app)
      .post('/api/admin/articles')
      .set('Cookie', cookie)
      .set('Origin', DEFAULT_APP_URL)
      .send({
        slug: 'draft-slug',
        category: 'konstitutsiya',
        title: { uz: 'Konstitutsiya 100% tahlil' },
        summary: { uz: 'Konstitutsiyaning asosiy qoidalari tahlili.' },
        body: { uz: Array.from({ length: 1200 }, () => 'qonun').join(' ') },
      });

    expect(createRes.status).toBe(201);
    const created = adminArticleResponseSchema.parse(createRes.body).article;
    expect(created.status).toBe('draft');
    expect(created.publishedAt).toBeNull();
    expect(created.slugLocked).toBe(false);
    expect(created.relatedTopicId).toBe('konstitutsiya');
    expect(created.authorName).toBe('Nodirbek Jalilov');
    expect(created.readingMinutes).toBe(10);
    expect(redisClient.values.size).toBe(0);
    expect(revalidator.revalidateTags).toHaveBeenLastCalledWith([
      'articles',
      'article:draft-slug',
      'sitemap',
    ]);

    const invalidTopicRes = await request(app)
      .post('/api/admin/articles')
      .set('Cookie', cookie)
      .set('Origin', DEFAULT_APP_URL)
      .send({
        slug: 'bad-topic-slug',
        category: 'konstitutsiya',
        relatedTopicId: 'nonexistent-topic',
        title: { uz: 'Boshqa maqola' },
        summary: { uz: 'Boshqa maqolaning qisqacha mazmuni.' },
        body: { uz: 'Matn.' },
      });
    expect(invalidTopicRes.status).toBe(422);
    expect(errorBody(invalidTopicRes).error.code).toBe('VALIDATION_ERROR');

    await request(app)
      .post('/api/admin/articles')
      .set('Cookie', cookie)
      .set('Origin', DEFAULT_APP_URL)
      .send({
        slug: 'second-article',
        category: 'mehnat-huquqi',
        title: { uz: 'Mehnat_huquqi asoslari' },
        summary: { uz: 'Mehnat shartnomasi tartibi va kafolatlari.' },
        body: { uz: 'Matn.' },
      });

    const dupSlugRes = await request(app)
      .post('/api/admin/articles')
      .set('Cookie', cookie)
      .set('Origin', DEFAULT_APP_URL)
      .send({
        slug: 'draft-slug',
        category: 'konstitutsiya',
        title: { uz: 'Takror slug' },
        summary: { uz: 'Takror slug bilan maqola sinovi.' },
        body: { uz: 'Matn.' },
      });
    expect(dupSlugRes.status).toBe(409);
    expect(errorBody(dupSlugRes).error.code).toBe('CONFLICT');

    // LIKE escaping check: '%' matches only the article containing literal '%'
    const likePercent = await request(app)
      .get('/api/admin/articles?q=%25&status=draft')
      .set('Cookie', cookie);
    expect(likePercent.status).toBe(200);
    const parsedPercent = adminArticleListResponseSchema.parse(likePercent.body);
    expect(parsedPercent.items.map((item) => item.id)).toEqual([created.id]);

    // Update draft slug + body + relatedTopicId
    currentTime = new Date('2026-04-01T11:00:00.000Z');
    const updateDraftRes = await request(app)
      .patch(`/api/admin/articles/${created.id}`)
      .set('Cookie', cookie)
      .set('Origin', DEFAULT_APP_URL)
      .send({
        slug: 'renamed-slug',
        relatedTopicId: 'mehnat',
        body: { uz: 'Qisqa yangilangan matn.' },
      });
    expect(updateDraftRes.status).toBe(200);
    const updatedDraft = adminArticleResponseSchema.parse(updateDraftRes.body).article;
    expect(updatedDraft.slug).toBe('renamed-slug');
    expect(updatedDraft.relatedTopicId).toBe('mehnat');
    expect(updatedDraft.readingMinutes).toBe(1);
    expect(revalidator.revalidateTags).toHaveBeenLastCalledWith([
      'articles',
      'article:renamed-slug',
      'article:draft-slug',
      'sitemap',
    ]);

    // Publish
    redisClient.values.set(`${ARTICLE_LIST_CACHE_PREFIX}uz:all:1:20`, '{}');
    currentTime = new Date('2026-04-02T09:00:00.000Z');
    const publishRes = await request(app)
      .post(`/api/admin/articles/${created.id}/publish`)
      .set('Cookie', cookie)
      .set('Origin', DEFAULT_APP_URL);
    expect(publishRes.status).toBe(200);
    const published = adminArticleResponseSchema.parse(publishRes.body).article;
    expect(published.status).toBe('published');
    expect(published.publishedAt).toBe('2026-04-02T09:00:00.000Z');
    expect(published.slugLocked).toBe(true);
    expect(redisClient.values.size).toBe(0);

    const publicFound = await request(app).get('/api/articles/renamed-slug');
    expect(publicFound.status).toBe(200);

    // Slug is locked after first publish -> 422 SLUG_LOCKED
    const lockedSlugRes = await request(app)
      .patch(`/api/admin/articles/${created.id}`)
      .set('Cookie', cookie)
      .set('Origin', DEFAULT_APP_URL)
      .send({ slug: 'another-slug' });
    expect(lockedSlugRes.status).toBe(422);
    expect(errorBody(lockedSlugRes).error.code).toBe('SLUG_LOCKED');

    // Unpublish keeps publishedAt and keeps slugLocked=true
    currentTime = new Date('2026-04-03T09:00:00.000Z');
    const unpublishRes = await request(app)
      .post(`/api/admin/articles/${created.id}/unpublish`)
      .set('Cookie', cookie)
      .set('Origin', DEFAULT_APP_URL);
    expect(unpublishRes.status).toBe(200);
    const unpublished = adminArticleResponseSchema.parse(unpublishRes.body).article;
    expect(unpublished.status).toBe('draft');
    expect(unpublished.publishedAt).toBe('2026-04-02T09:00:00.000Z');
    expect(unpublished.slugLocked).toBe(true);

    const publicAfterUnpublish = await request(app).get('/api/articles/renamed-slug');
    expect(publicAfterUnpublish.status).toBe(404);

    // Re-publish preserves original publishedAt
    currentTime = new Date('2026-04-04T09:00:00.000Z');
    const republishRes = await request(app)
      .post(`/api/admin/articles/${created.id}/publish`)
      .set('Cookie', cookie)
      .set('Origin', DEFAULT_APP_URL);
    expect(republishRes.status).toBe(200);
    expect(adminArticleResponseSchema.parse(republishRes.body).article.publishedAt).toBe(
      '2026-04-02T09:00:00.000Z',
    );

    // Soft delete
    currentTime = new Date('2026-04-05T09:00:00.000Z');
    const deleteRes = await request(app)
      .delete(`/api/admin/articles/${created.id}`)
      .set('Cookie', cookie)
      .set('Origin', DEFAULT_APP_URL);
    expect(deleteRes.status).toBe(200);
    expect(adminDeleteArticleResponseSchema.parse(deleteRes.body)).toEqual({ ok: true });

    const getDeletedAdmin = await request(app)
      .get(`/api/admin/articles/${created.id}`)
      .set('Cookie', cookie);
    expect(getDeletedAdmin.status).toBe(404);

    const getDeletedPublic = await request(app).get('/api/articles/renamed-slug');
    expect(getDeletedPublic.status).toBe(404);

    // Verify 1 audit_log row per write for this article with before/after
    const logs = await t.db.select().from(auditLog).where(eq(auditLog.entityId, created.id));
    expect(logs.map((entry) => entry.action)).toEqual([
      'article.create',
      'article.update',
      'article.publish',
      'article.unpublish',
      'article.publish',
      'article.delete',
    ]);
    expect(logs[0]!.before).toBeNull();
    expect(logs[0]!.after).toMatchObject({ slug: 'draft-slug', status: 'draft' });
    expect(logs[1]!.before).toMatchObject({ slug: 'draft-slug' });
    expect(logs[1]!.after).toMatchObject({ slug: 'renamed-slug', relatedTopicId: 'mehnat' });
    expect(logs[5]!.after).toMatchObject({ deletedAt: '2026-04-05T09:00:00.000Z' });
  });

  it('succeeds even when revalidator rejects after transaction commit', async () => {
    const admin = await insertUser(t.db, { email: 'admin2@myhuquqpro.uz', role: 'admin' });
    const cookie = await signAdminCookie(admin.id);
    const revalidator = {
      revalidateTags: vi.fn().mockRejectedValue(new Error('front unreachable')),
    };

    const { app } = buildTestApp({
      db: t.handle,
      revalidator,
    });

    const res = await request(app)
      .post('/api/admin/articles')
      .set('Cookie', cookie)
      .set('Origin', DEFAULT_APP_URL)
      .send({
        slug: 'resilient-article',
        category: 'huquqiy-maslahat',
        title: { uz: 'Huquqiy maslahat maqolasi' },
        summary: { uz: 'Revalidator xato qilsa ham yozuv saqlanadi.' },
        body: { uz: 'Asosiy matn.' },
      });

    expect(res.status).toBe(201);
    const created = adminArticleResponseSchema.parse(res.body).article;
    const fetched = await request(app)
      .get(`/api/admin/articles/${created.id}`)
      .set('Cookie', cookie);
    expect(fetched.status).toBe(200);
  });
});
