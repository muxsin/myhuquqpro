import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { FakeRedisClient, fakeRedisHandle } from '../../../tests/helpers/fake-redis.js';
import { fakeDb } from '../../../tests/helpers/fake-db.js';
import { buildTestApp } from '../../../tests/helpers/test-app.js';
import { liveResponseSchema, readyResponseSchema } from './health.schema.js';

describe('GET /api/health/live', () => {
  it('returns ok without caching', async () => {
    const { app } = buildTestApp();
    const res = await request(app).get('/api/health/live');
    expect(res.status).toBe(200);
    expect(liveResponseSchema.parse(res.body)).toEqual({ status: 'ok' });
    expect(res.headers['cache-control']).toBe('no-store');
  });

  it('ignores query input', async () => {
    const { app } = buildTestApp();
    const res = await request(app).get("/api/health/live?x=' OR 1=1");
    expect(res.status).toBe(200);
  });

  it('does not accept other methods', async () => {
    const { app } = buildTestApp();
    expect((await request(app).delete('/api/health/live')).status).toBe(404);
  });
});

describe('GET /api/health/ready', () => {
  it('reports redis false when it is not configured', async () => {
    const { app } = buildTestApp({ redis: null });
    const res = await request(app).get('/api/health/ready');
    expect(res.status).toBe(200);
    expect(readyResponseSchema.parse(res.body)).toEqual({
      status: 'ok',
      redis: false,
      postgres: true,
    });
  });

  it('reports redis true when it answers', async () => {
    const { app } = buildTestApp({ redis: fakeRedisHandle(new FakeRedisClient(), true) });
    const res = await request(app).get('/api/health/ready');
    expect(res.status).toBe(200);
    expect(readyResponseSchema.parse(res.body)).toEqual({
      status: 'ok',
      redis: true,
      postgres: true,
    });
  });

  it('reports redis false and still serves when redis is down', async () => {
    const { app } = buildTestApp({ redis: fakeRedisHandle(new FakeRedisClient(), false) });
    const res = await request(app).get('/api/health/ready');
    expect(res.status).toBe(200);
    expect(readyResponseSchema.parse(res.body)).toEqual({
      status: 'ok',
      redis: false,
      postgres: true,
    });
  });

  it('answers 503 when postgres is down', async () => {
    const { app } = buildTestApp({ db: fakeDb(false) });
    const res = await request(app).get('/api/health/ready');
    expect(res.status).toBe(503);
    expect(res.headers['cache-control']).toBe('no-store');
    expect(readyResponseSchema.parse(res.body)).toEqual({
      status: 'unavailable',
      redis: false,
      postgres: false,
    });
  });

  it('keeps the redis status when postgres is down', async () => {
    const { app } = buildTestApp({
      db: fakeDb(false),
      redis: fakeRedisHandle(new FakeRedisClient(), true),
    });
    const res = await request(app).get('/api/health/ready');
    expect(res.status).toBe(503);
    expect(res.body).toEqual({ status: 'unavailable', redis: true, postgres: false });
  });
});
