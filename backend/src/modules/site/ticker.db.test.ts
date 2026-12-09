import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { buildAdminRig, ORIGIN } from '../../../tests/helpers/admin-content-rig.js';
import { FakeRedisClient, fakeRedisHandle } from '../../../tests/helpers/fake-redis.js';
import { buildTestApp } from '../../../tests/helpers/test-app.js';
import { useTestDb } from '../../../tests/setup/db.js';
import { TICKER_SETTING_KEY } from '../../core/config/admin-content.js';
import { TICKER_CACHE_KEY, TICKER_CACHE_TTL_SECONDS } from '../../core/config/constants.js';
import { DEFAULT_TICKER_LINES } from '../../core/config/site.js';
import { siteSettings } from '../../core/db/schema/content.js';
import { publicTickerResponseSchema } from './ticker.schema.js';

const t = useTestDb();

describe('GET /api/ticker (postgres)', () => {
  it('returns the 4 default ticker lines when no setting exists and caches in Redis for 300s', async () => {
    const redisClient = new FakeRedisClient();
    const { app } = buildTestApp({
      db: t.handle,
      redis: fakeRedisHandle(redisClient, true),
    });

    const res = await request(app).get('/api/ticker');
    expect(res.status).toBe(200);
    const parsed = publicTickerResponseSchema.parse(res.body);
    expect(parsed.lines).toHaveLength(DEFAULT_TICKER_LINES.length);
    expect(redisClient.ttlExArgs.get(TICKER_CACHE_KEY)).toBe(TICKER_CACHE_TTL_SECONDS);

    // Cache hit ignores subsequent DB change until invalidated
    await t.db.insert(siteSettings).values({
      key: TICKER_SETTING_KEY,
      value: { lines: [{ text: { uz: 'New DB row' }, url: null }] },
    });
    const cachedRes = await request(app).get('/api/ticker');
    expect(cachedRes.status).toBe(200);
    expect(cachedRes.body).toEqual(parsed);
    expect(redisClient.calls).toContain(`get:${TICKER_CACHE_KEY}`);

    // Redis failure falls back to Postgres
    redisClient.mode = 'fail';
    const fallbackRes = await request(app).get('/api/ticker');
    expect(fallbackRes.status).toBe(200);
    expect(publicTickerResponseSchema.parse(fallbackRes.body)).toEqual({
      lines: [{ text: { uz: 'New DB row' }, url: null }],
    });
  });

  it('re-validates URLs on read (http/https allowed, javascript rejected) and keeps HTML literal', async () => {
    await t.db.insert(siteSettings).values({
      key: TICKER_SETTING_KEY,
      value: {
        lines: [
          'x | javascript:alert(1)',
          '<img src=x onerror=alert(1)>',
          { text: { uz: 'Http source' }, url: 'http://lex.uz' },
          { text: { uz: 'Https source' }, url: 'https://t.me/Nodirbek_Jalilov' },
          { text: { uz: 'Evil object' }, url: 'javascript:alert(1)' },
        ],
      },
    });

    const { app } = buildTestApp({ db: t.handle });
    const res = await request(app).get('/api/ticker');
    expect(res.status).toBe(200);
    expect(publicTickerResponseSchema.parse(res.body)).toEqual({
      lines: [
        { text: { uz: 'x' }, url: null },
        { text: { uz: '<img src=x onerror=alert(1)>' }, url: null },
        { text: { uz: 'Http source' }, url: 'http://lex.uz' },
        { text: { uz: 'Https source' }, url: 'https://t.me/Nodirbek_Jalilov' },
        { text: { uz: 'Evil object' }, url: null },
      ],
    });
  });

  it('returns empty lines when stored setting explicitly has empty lines', async () => {
    await t.db.insert(siteSettings).values({
      key: TICKER_SETTING_KEY,
      value: { lines: [] },
    });

    const { app } = buildTestApp({ db: t.handle });
    const res = await request(app).get('/api/ticker');
    expect(res.status).toBe(200);
    expect(publicTickerResponseSchema.parse(res.body)).toEqual({ lines: [] });
  });

  it('invalidates ticker Redis cache on admin PUT /api/admin/ticker and POST /api/admin/ticker/reset', async () => {
    const r = await buildAdminRig(t.db, t.handle);

    // Warm cache with defaults
    const initial = await request(r.app).get('/api/ticker');
    expect(initial.status).toBe(200);
    expect(r.redis.values.has(TICKER_CACHE_KEY)).toBe(true);

    // Admin PUT invalidates cache
    const updated = await request(r.app)
      .put('/api/admin/ticker')
      .set('Cookie', r.adminCookie)
      .set('Origin', ORIGIN)
      .send({
        lines: [{ text: { uz: 'Yangi eʼlon' }, url: 'https://t.me/Nodirbek_Jalilov' }],
      });
    expect(updated.status).toBe(200);
    expect(r.redis.values.has(TICKER_CACHE_KEY)).toBe(false);

    const afterPut = await request(r.app).get('/api/ticker');
    expect(afterPut.status).toBe(200);
    expect(publicTickerResponseSchema.parse(afterPut.body)).toEqual({
      lines: [{ text: { uz: 'Yangi eʼlon' }, url: 'https://t.me/Nodirbek_Jalilov' }],
    });
    expect(r.redis.values.has(TICKER_CACHE_KEY)).toBe(true);

    // Admin reset invalidates cache
    const reset = await request(r.app)
      .post('/api/admin/ticker/reset')
      .set('Cookie', r.adminCookie)
      .set('Origin', ORIGIN);
    expect(reset.status).toBe(200);
    expect(r.redis.values.has(TICKER_CACHE_KEY)).toBe(false);

    const afterReset = await request(r.app).get('/api/ticker');
    expect(afterReset.status).toBe(200);
    expect(publicTickerResponseSchema.parse(afterReset.body).lines).toHaveLength(
      DEFAULT_TICKER_LINES.length,
    );
  });
});
