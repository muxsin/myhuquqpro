import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { FakeRedisClient, fakeRedisHandle } from '../tests/helpers/fake-redis.js';
import { errorBody } from '../tests/helpers/http.js';
import { LEVEL } from '../tests/helpers/capture-logger.js';
import { buildTestApp } from '../tests/helpers/test-app.js';
import type { TestApp } from '../tests/helpers/test-app.js';

describe('app pipeline', () => {
  it('returns the 404 error shape for unknown routes', async () => {
    const { app } = buildTestApp();
    const res = await request(app).get('/api/nope');
    expect(res.status).toBe(404);
    expect(errorBody(res)).toEqual({ error: { code: 'NOT_FOUND', message: 'Route not found' } });
  });

  it('sets security headers and hides the framework', async () => {
    const { app } = buildTestApp();
    const res = await request(app).get('/api/health/live');
    expect(res.headers['x-powered-by']).toBeUndefined();
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['strict-transport-security']).toBe('max-age=31536000');
  });

  it('generates a server request id and ignores the client one', async () => {
    const { app, lines } = buildTestApp();
    const res = await request(app).get('/api/health/live').set('x-request-id', 'client-chosen');
    const id = res.headers['x-request-id'];
    expect(id).toMatch(/^[0-9a-f-]{36}$/);
    const logged = lines.find((l) => l.msg === 'request completed');
    expect(logged?.['req']).toMatchObject({ id });
  });

  it.each([
    {
      status: 400,
      send: (app: TestApp['app']) =>
        request(app).post('/api/health/live').set('Content-Type', 'application/json').send('{"a":'),
    },
    {
      status: 413,
      send: (app: TestApp['app']) =>
        request(app)
          .post('/api/health/live')
          .send({ text: 'x'.repeat(101 * 1024) }),
    },
  ])('logs a $status rejected before routing with its request id', async ({ status, send }) => {
    const { app, lines } = buildTestApp();
    const res = await send(app);
    expect(res.status).toBe(status);
    const line = lines.find((l) => l.msg === 'request completed');
    expect(line?.level).toBe(LEVEL.warn);
    expect(line?.['req']).toMatchObject({ id: res.headers['x-request-id'] });
    expect(line?.['res']).toMatchObject({ statusCode: status });
  });

  it('logs a 429 with its request id', async () => {
    const { app, lines } = buildTestApp({ env: { RATE_LIMIT_PER_MINUTE: 1 } });
    await request(app).get('/api/health/live');
    const res = await request(app).get('/api/health/live');
    expect(res.status).toBe(429);
    const line = lines.filter((l) => l.msg === 'request completed').at(-1);
    expect(line?.['req']).toMatchObject({ id: res.headers['x-request-id'] });
    expect(line?.['res']).toMatchObject({ statusCode: 429 });
  });

  it('logs the path without the query string', async () => {
    const { app, lines, raw } = buildTestApp();
    await request(app).get('/api/health/live?token=leaked-token&email=a@b.uz');
    const line = lines.find((l) => l.msg === 'request completed');
    expect(line?.['req']).toMatchObject({ method: 'GET', path: '/api/health/live' });
    expect(raw.join('')).not.toContain('leaked-token');
  });

  it('redacts cookies in request logs', async () => {
    const { app, raw } = buildTestApp();
    await request(app).get('/api/health/live').set('Cookie', 'mhp_session=very-secret');
    expect(raw.join('')).not.toContain('very-secret');
  });

  it('rejects malformed json with 400', async () => {
    const { app } = buildTestApp();
    const res = await request(app)
      .post('/api/health/live')
      .set('Content-Type', 'application/json')
      .send('{"a":');
    expect(res.status).toBe(400);
    expect(errorBody(res).error.code).toBe('BAD_REQUEST');
  });

  it('rejects bodies over 100 kb with 413', async () => {
    const { app } = buildTestApp();
    const res = await request(app)
      .post('/api/health/live')
      .send({ text: 'x'.repeat(101 * 1024) });
    expect(res.status).toBe(413);
    expect(errorBody(res).error.code).toBe('PAYLOAD_TOO_LARGE');
  });

  it('accepts bodies under the limit', async () => {
    const { app } = buildTestApp();
    const res = await request(app)
      .post('/api/health/nope')
      .send({ text: 'x'.repeat(90 * 1024) });
    expect(res.status).toBe(404);
  });

  it('rate limits per minute with 429 and standard headers', async () => {
    const { app } = buildTestApp({ env: { RATE_LIMIT_PER_MINUTE: 3 } });
    for (let i = 0; i < 3; i += 1) {
      expect((await request(app).get('/api/health/live')).status).toBe(200);
    }
    const res = await request(app).get('/api/health/live');
    expect(res.status).toBe(429);
    expect(errorBody(res).error.code).toBe('RATE_LIMITED');
    expect(res.headers['ratelimit-policy']).toBeDefined();
    expect(res.headers['retry-after']).toBeDefined();
  });

  it('rate limits through redis when it is up', async () => {
    const client = new FakeRedisClient();
    const { app } = buildTestApp({
      redis: fakeRedisHandle(client),
      env: { RATE_LIMIT_PER_MINUTE: 2 },
    });
    await request(app).get('/api/health/live');
    await request(app).get('/api/health/live');
    expect((await request(app).get('/api/health/live')).status).toBe(429);
    expect([...client.counters.values()]).toEqual([3]);
  });

  it('keeps rate limiting in memory when redis fails', async () => {
    const client = new FakeRedisClient();
    client.mode = 'fail';
    const { app } = buildTestApp({
      redis: fakeRedisHandle(client),
      env: { RATE_LIMIT_PER_MINUTE: 1 },
    });
    expect((await request(app).get('/api/health/live')).status).toBe(200);
    expect((await request(app).get('/api/health/live')).status).toBe(429);
  });
});
