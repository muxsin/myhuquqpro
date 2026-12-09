import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { captureLogger, LEVEL } from '../../../tests/helpers/capture-logger.js';
import { fakeDb } from '../../../tests/helpers/fake-db.js';
import { FakeRedisClient, fakeRedisHandle } from '../../../tests/helpers/fake-redis.js';
import { errorBody } from '../../../tests/helpers/http.js';
import { buildTestApp } from '../../../tests/helpers/test-app.js';
import type { AuthUser } from '../../core/auth/active-user.js';
import { signAccessToken } from '../../core/auth/tokens.js';
import { CACHE_PREFIXES } from '../../core/cache/keys.js';
import { ARTICLE_ADMIN_RATE_LIMIT, ARTICLE_BODY_MAX } from '../../core/config/articles.js';
import {
  ACCESS_COOKIE_NAME,
  DEFAULT_APP_URL,
  DEV_JWT_ACCESS_SECRET,
} from '../../core/config/constants.js';
import type { RootDatabase } from '../../core/db/tx.js';
import { createArticlesService } from './articles.service.js';

const ADMIN_ID = '01950000-0000-7000-8000-000000000001';
const USER_ID = '01950000-0000-7000-8000-000000000002';
const ARTICLE_ID = '01950000-0000-7000-8000-000000000010';

function makeAuthUser(role: 'user' | 'admin'): AuthUser {
  return {
    id: role === 'admin' ? ADMIN_ID : USER_ID,
    email: role === 'admin' ? 'admin@myhuquqpro.uz' : 'user@myhuquqpro.uz',
    name: role === 'admin' ? 'Admin' : 'User',
    role,
    isOwner: role === 'admin',
    locale: 'uz',
    proUntil: null,
    coins: 0,
    xp: 0,
    attemptsCount: 0,
    bestPercent: null,
    bestGrade: null,
  };
}

async function signCookie(role: 'user' | 'admin') {
  const token = await signAccessToken(
    { sub: role === 'admin' ? ADMIN_ID : USER_ID, role },
    { secret: DEV_JWT_ACCESS_SECRET, ttlMinutes: 15 },
  );
  return `${ACCESS_COOKIE_NAME}=${token}`;
}

function fakeAuthDb(user?: AuthUser): RootDatabase {
  const where = vi.fn().mockResolvedValue(user ? [user] : []);
  const from = vi.fn().mockReturnValue({ where });
  const select = vi.fn().mockReturnValue({ from });
  return {
    ...fakeDb(),
    transaction: vi.fn(),
    select,
  } as unknown as RootDatabase;
}

const validPayload = {
  slug: 'konstitutsiya-sharhi',
  category: 'konstitutsiya',
  title: { uz: 'Konstitutsiya sharhi' },
  summary: { uz: 'Oʻzbekiston Konstitutsiyasi haqida qisqa sharh.' },
  body: { uz: '## Kirish\n\nAsosiy matn.' },
};

describe('admin article routes auth, origin, limits, and preview (unit)', () => {
  it('returns 401 UNAUTHORIZED for guests on all admin article endpoints', async () => {
    const { app } = buildTestApp({ db: { ...fakeDb(), db: fakeAuthDb() } });

    for (const reqPromise of [
      request(app).get('/api/admin/articles'),
      request(app).get(`/api/admin/articles/${ARTICLE_ID}`),
      request(app)
        .post('/api/admin/articles/preview')
        .set('Origin', DEFAULT_APP_URL)
        .send({ markdown: 'hi' }),
      request(app).post('/api/admin/articles').set('Origin', DEFAULT_APP_URL).send(validPayload),
      request(app)
        .patch(`/api/admin/articles/${ARTICLE_ID}`)
        .set('Origin', DEFAULT_APP_URL)
        .send({ title: { uz: 'Yangi' } }),
      request(app).post(`/api/admin/articles/${ARTICLE_ID}/publish`).set('Origin', DEFAULT_APP_URL),
      request(app)
        .post(`/api/admin/articles/${ARTICLE_ID}/unpublish`)
        .set('Origin', DEFAULT_APP_URL),
      request(app).delete(`/api/admin/articles/${ARTICLE_ID}`).set('Origin', DEFAULT_APP_URL),
    ]) {
      const res = await reqPromise;
      expect(res.status).toBe(401);
      expect(errorBody(res).error.code).toBe('UNAUTHORIZED');
      expect(res.headers['cache-control']).toContain('no-store');
    }
  });

  it('returns 403 FORBIDDEN for non-admin users', async () => {
    const { app } = buildTestApp({ db: { ...fakeDb(), db: fakeAuthDb(makeAuthUser('user')) } });
    const cookie = await signCookie('user');

    for (const reqPromise of [
      request(app).get('/api/admin/articles').set('Cookie', cookie),
      request(app).get(`/api/admin/articles/${ARTICLE_ID}`).set('Cookie', cookie),
      request(app)
        .post('/api/admin/articles/preview')
        .set('Cookie', cookie)
        .set('Origin', DEFAULT_APP_URL)
        .send({ markdown: 'hi' }),
      request(app)
        .post('/api/admin/articles')
        .set('Cookie', cookie)
        .set('Origin', DEFAULT_APP_URL)
        .send(validPayload),
      request(app)
        .patch(`/api/admin/articles/${ARTICLE_ID}`)
        .set('Cookie', cookie)
        .set('Origin', DEFAULT_APP_URL)
        .send({ title: { uz: 'Yangi' } }),
      request(app)
        .post(`/api/admin/articles/${ARTICLE_ID}/publish`)
        .set('Cookie', cookie)
        .set('Origin', DEFAULT_APP_URL),
      request(app)
        .post(`/api/admin/articles/${ARTICLE_ID}/unpublish`)
        .set('Cookie', cookie)
        .set('Origin', DEFAULT_APP_URL),
      request(app)
        .delete(`/api/admin/articles/${ARTICLE_ID}`)
        .set('Cookie', cookie)
        .set('Origin', DEFAULT_APP_URL),
    ]) {
      const res = await reqPromise;
      expect(res.status).toBe(403);
      expect(errorBody(res).error.code).toBe('FORBIDDEN');
    }
  });

  it('returns 403 FORBIDDEN on write endpoints when Origin is missing, null, or mismatched', async () => {
    const { app } = buildTestApp({ db: { ...fakeDb(), db: fakeAuthDb(makeAuthUser('admin')) } });
    const cookie = await signCookie('admin');

    for (const origin of [undefined, 'null', 'https://evil.example', 'http://localhost:3001']) {
      const req = request(app)
        .post('/api/admin/articles/preview')
        .set('Cookie', cookie)
        .send({ markdown: '## Test' });
      if (origin !== undefined) req.set('Origin', origin);
      const res = await req;
      expect(res.status).toBe(403);
      expect(errorBody(res).error.code).toBe('FORBIDDEN');
    }
  });

  it('returns 422 VALIDATION_ERROR for invalid create, update, query, params, and oversized body', async () => {
    const { app } = buildTestApp({ db: { ...fakeDb(), db: fakeAuthDb(makeAuthUser('admin')) } });
    const cookie = await signCookie('admin');

    const badPayloads = [
      { ...validPayload, slug: 'Bad_Slug' },
      { ...validPayload, category: 'unknown-category' },
      { ...validPayload, title: { uz: 'ab' } },
      { ...validPayload, title: { uz: 'a'.repeat(201) } },
      { ...validPayload, summary: { uz: 'short' } },
      { ...validPayload, summary: { uz: 'a'.repeat(401) } },
      { ...validPayload, body: { uz: '' } },
      { ...validPayload, body: { uz: 'a'.repeat(ARTICLE_BODY_MAX + 1) } },
      { ...validPayload, body: { uz: 'ok', ru: 'a'.repeat(ARTICLE_BODY_MAX + 1) } },
      { ...validPayload, authorName: 'a'.repeat(121) },
    ];

    for (const payload of badPayloads) {
      const res = await request(app)
        .post('/api/admin/articles')
        .set('Cookie', cookie)
        .set('Origin', DEFAULT_APP_URL)
        .send(payload);
      expect(res.status).toBe(422);
      expect(errorBody(res).error.code).toBe('VALIDATION_ERROR');
    }

    const emptyPatch = await request(app)
      .patch(`/api/admin/articles/${ARTICLE_ID}`)
      .set('Cookie', cookie)
      .set('Origin', DEFAULT_APP_URL)
      .send({});
    expect(emptyPatch.status).toBe(422);

    const strictPatch = await request(app)
      .patch(`/api/admin/articles/${ARTICLE_ID}`)
      .set('Cookie', cookie)
      .set('Origin', DEFAULT_APP_URL)
      .send({ status: 'published' });
    expect(strictPatch.status).toBe(422);

    const badId = await request(app).get('/api/admin/articles/not-a-uuid').set('Cookie', cookie);
    expect(badId.status).toBe(422);

    const badQuery = await request(app)
      .get('/api/admin/articles?status=archived&size=51')
      .set('Cookie', cookie);
    expect(badQuery.status).toBe(422);

    const hugePageQuery = await request(app)
      .get('/api/admin/articles?page=10001')
      .set('Cookie', cookie);
    expect(hugePageQuery.status).toBe(422);
    expect(errorBody(hugePageQuery).error.code).toBe('VALIDATION_ERROR');
  });

  it('allows up to 256kb JSON on /api/admin/articles while keeping 100kb limit elsewhere', async () => {
    const { app } = buildTestApp({ db: { ...fakeDb(), db: fakeAuthDb(makeAuthUser('admin')) } });
    const cookie = await signCookie('admin');

    const largeMarkdown = 'a '.repeat(75_000); // ~150kb (> global 100kb limit, parsed before 422)
    const okPreview = await request(app)
      .post('/api/admin/articles/preview')
      .set('Cookie', cookie)
      .set('Origin', DEFAULT_APP_URL)
      .send({ markdown: largeMarkdown });
    expect(okPreview.status).toBe(422);

    const tooLargeAdmin = await request(app)
      .post('/api/admin/articles/preview')
      .set('Cookie', cookie)
      .set('Origin', DEFAULT_APP_URL)
      .send({ markdown: 'a'.repeat(270 * 1024) });
    expect(tooLargeAdmin.status).toBe(413);
    expect(errorBody(tooLargeAdmin).error.code).toBe('PAYLOAD_TOO_LARGE');

    const tooLargeElsewhere = await request(app)
      .post('/api/health/live')
      .send({ text: 'a'.repeat(105 * 1024) });
    expect(tooLargeElsewhere.status).toBe(413);
    expect(errorBody(tooLargeElsewhere).error.code).toBe('PAYLOAD_TOO_LARGE');
  });

  it('renders sanitized preview on POST /api/admin/articles/preview before /:id', async () => {
    const revalidator = { revalidateTags: vi.fn().mockResolvedValue(undefined) };
    const { app } = buildTestApp({
      db: { ...fakeDb(), db: fakeAuthDb(makeAuthUser('admin')) },
      revalidator,
    });
    const cookie = await signCookie('admin');

    const res = await request(app)
      .post('/api/admin/articles/preview')
      .set('Cookie', cookie)
      .set('Origin', DEFAULT_APP_URL)
      .send({
        markdown:
          '## Sarlavha\n\n<script>alert(1)</script>\n\n[X](javascript:alert(1))\n\n[Ok](https://lex.uz)',
      });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      toc: [{ id: 'sarlavha', text: 'Sarlavha', level: 2 }],
      readingMinutes: 1,
    });
    const html = (res.body as { html: string }).html;
    expect(html).not.toMatch(/<script/i);
    expect(html).not.toMatch(/href\s*=\s*["']\s*javascript:/i);
    expect(html).toContain('<a href="https://lex.uz" rel="noopener noreferrer nofollow">Ok</a>');
    expect(revalidator.revalidateTags).not.toHaveBeenCalled();
  });

  it('enforces ARTICLE_ADMIN_RATE_LIMIT on admin writes', async () => {
    const { app } = buildTestApp({ db: { ...fakeDb(), db: fakeAuthDb(makeAuthUser('admin')) } });
    const cookie = await signCookie('admin');

    for (let i = 0; i < ARTICLE_ADMIN_RATE_LIMIT; i += 1) {
      const res = await request(app)
        .post('/api/admin/articles/preview')
        .set('Cookie', cookie)
        .set('Origin', DEFAULT_APP_URL)
        .send({ markdown: 'ok' });
      expect(res.status).toBe(200);
    }

    const limited = await request(app)
      .post('/api/admin/articles/preview')
      .set('Cookie', cookie)
      .set('Origin', DEFAULT_APP_URL)
      .send({ markdown: 'ok' });
    expect(limited.status).toBe(429);
    expect(errorBody(limited).error.code).toBe('RATE_LIMITED');
  });

  it('logs an error and resolves if revalidator throws unexpectedly after write commit', async () => {
    const client = new FakeRedisClient();
    client.values.set(`${CACHE_PREFIXES.articlesList}uz:all:1:20`, '{}');
    client.values.set(`${CACHE_PREFIXES.articlesSlug}uz:my-slug`, '{}');

    const now = new Date('2026-03-01T00:00:00.000Z');
    const createdRow = {
      id: ARTICLE_ID,
      legacyId: null,
      slug: 'my-slug',
      category: 'konstitutsiya',
      relatedTopicId: null,
      title: { uz: 'Konstitutsiya sharhi' },
      summary: { uz: 'Oʻzbekiston Konstitutsiyasi haqida qisqa sharh.' },
      body: { uz: 'Matn' },
      authorName: 'Nodirbek Jalilov',
      status: 'draft' as const,
      publishedAt: null,
      readingMinutes: 1,
      createdBy: ADMIN_ID,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    };

    const tx = {
      select: vi
        .fn()
        .mockReturnValueOnce({
          from: vi.fn().mockReturnValue({
            where: vi.fn().mockReturnValue({ limit: vi.fn().mockResolvedValue([]) }),
          }),
        })
        .mockReturnValueOnce({
          from: vi.fn().mockReturnValue({
            where: vi.fn().mockReturnValue({ limit: vi.fn().mockResolvedValue([]) }),
          }),
        }),
      insert: vi
        .fn()
        .mockReturnValueOnce({
          values: vi.fn().mockReturnValue({
            returning: vi.fn().mockResolvedValue([createdRow]),
          }),
        })
        .mockReturnValueOnce({
          values: vi.fn().mockReturnValue({
            returning: vi.fn().mockResolvedValue([{ id: 'audit-1' }]),
          }),
        }),
    };
    const db = {
      transaction: vi.fn((fn: (t: unknown) => Promise<unknown>) => fn(tx)),
    } as unknown as RootDatabase;

    const { logger, lines } = captureLogger();
    const revalidator = {
      revalidateTags: vi.fn().mockRejectedValue(new Error('revalidate exploded')),
    };
    const service = createArticlesService({
      db,
      redis: fakeRedisHandle(client, true),
      logger,
      revalidator,
    });

    const result = await service.adminCreate(
      {
        slug: 'my-slug',
        category: 'konstitutsiya',
        title: { uz: 'Konstitutsiya sharhi' },
        summary: { uz: 'Oʻzbekiston Konstitutsiyasi haqida qisqa sharh.' },
        body: { uz: 'Matn' },
      },
      { actorId: ADMIN_ID, ip: '127.0.0.1' },
    );

    expect(result.article.slug).toBe('my-slug');
    expect(client.values.size).toBe(0);
    expect(lines.some((line) => line.level === LEVEL.error)).toBe(true);
  });
});
