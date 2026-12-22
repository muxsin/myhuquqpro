import { createServer } from 'node:http';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { fakeDb } from '../tests/helpers/fake-db.js';
import { FakeRedisClient, fakeRedisHandle } from '../tests/helpers/fake-redis.js';
import { errorBody } from '../tests/helpers/http.js';
import { LEVEL } from '../tests/helpers/capture-logger.js';
import { buildTestApp } from '../tests/helpers/test-app.js';
import type { TestApp } from '../tests/helpers/test-app.js';
import {
  AUTH_ROUTE_RATE_LIMIT_MAX,
  CERTIFICATE_VERIFY_RATE_LIMIT,
  RATE_LIMIT_KEY_PREFIX,
  SSR_RATE_LIMIT_KEY,
  SSR_RATE_LIMIT_PER_MINUTE,
} from './core/config/constants.js';
import type { RootDatabase } from './core/db/tx.js';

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

describe('global rate limit by request class', () => {
  const PATH = '/api/health/live';
  const GLOBAL_PREFIX = `${RATE_LIMIT_KEY_PREFIX}global:`;
  const SSR_KEY = `${GLOBAL_PREFIX}${SSR_RATE_LIMIT_KEY}`;
  const PUBLIC_IP = '203.0.113.5';
  const OTHER_IP = '203.0.113.6';

  function setup(trustProxy = 1) {
    const client = new FakeRedisClient();
    const { app } = buildTestApp({
      redis: fakeRedisHandle(client),
      env: { TRUST_PROXY: trustProxy, RATE_LIMIT_PER_MINUTE: 2 },
    });
    const ssr = () => request(app).get(PATH);
    const from = (forwardedFor: string) =>
      request(app).get(PATH).set('X-Forwarded-For', forwardedFor);
    return { app, client, ssr, from };
  }

  it('gives loopback requests without X-Forwarded-For the ssr limit', async () => {
    const { app, client, ssr } = setup();
    for (let i = 0; i < 5; i += 1) {
      const res = await ssr();
      expect(res.status).toBe(200);
      expect(res.headers['ratelimit-policy']).toContain('q=12000;');
    }
    expect((await request(app).head(PATH)).headers['ratelimit-policy']).toContain('q=12000;');
    expect([...client.counters]).toEqual([[SSR_KEY, 6]]);
  });

  it('works the same on the memory store', async () => {
    const { app } = buildTestApp({ env: { TRUST_PROXY: 1, RATE_LIMIT_PER_MINUTE: 1 } });
    const from = () => request(app).get(PATH).set('X-Forwarded-For', PUBLIC_IP);
    expect((await from()).status).toBe(200);
    expect((await from()).status).toBe(429);
    expect((await request(app).get(PATH)).status).toBe(200);
    expect((await request(app).get(PATH)).status).toBe(200);
  });

  it('blocks only ssr when the ssr bucket is used up', async () => {
    const { client, ssr, from } = setup();
    client.counters.set(SSR_KEY, SSR_RATE_LIMIT_PER_MINUTE - 1);
    expect((await ssr()).status).toBe(200);
    const blocked = await ssr();
    expect(blocked.status).toBe(429);
    expect(errorBody(blocked).error.code).toBe('RATE_LIMITED');
    expect((await from(PUBLIC_IP)).status).toBe(200);
    expect((await from(OTHER_IP)).status).toBe(200);
  });

  it('blocks only the public ip that is over its limit', async () => {
    const { ssr, from } = setup();
    expect((await from(PUBLIC_IP)).headers['ratelimit-policy']).toContain('q=2;');
    expect((await from(PUBLIC_IP)).status).toBe(200);
    expect((await from(PUBLIC_IP)).status).toBe(429);
    expect((await from(OTHER_IP)).status).toBe(200);
    expect((await ssr()).status).toBe(200);
  });

  it.each(['127.0.0.1', '::1', '::ffff:127.0.0.1', '', ',', 'garbage', SSR_RATE_LIMIT_KEY])(
    'keeps a forged X-Forwarded-For of "%s" out of the ssr bucket',
    async (value) => {
      const { client, from } = setup();
      const first = await from(value);
      expect(first.headers['ratelimit-policy']).toContain('q=2;');
      expect((await from(value)).status).toBe(200);
      expect((await from(value)).status).toBe(429);
      expect(client.counters.has(SSR_KEY)).toBe(false);
      expect([...client.counters.values()]).toEqual([3]);
    },
  );

  it('does not give a new bucket when the left X-Forwarded-For value changes', async () => {
    const { client, from } = setup();
    expect((await from(`198.51.100.1, ${PUBLIC_IP}`)).status).toBe(200);
    expect((await from(`127.0.0.1, ${PUBLIC_IP}`)).status).toBe(200);
    expect((await from(`${SSR_RATE_LIMIT_KEY}, ${PUBLIC_IP}`)).status).toBe(429);
    expect([...client.counters]).toEqual([[`${GLOBAL_PREFIX}ip:${PUBLIC_IP}`, 3]]);
  });

  it('limits a loopback POST without the header per ip', async () => {
    const { app, client } = setup();
    const post = () => request(app).post(PATH).send({});
    expect((await post()).headers['ratelimit-policy']).toContain('q=2;');
    expect((await post()).status).toBe(404);
    expect((await post()).status).toBe(429);
    expect(client.counters.has(SSR_KEY)).toBe(false);
  });

  it('limits a non-loopback socket without the header per ip', async () => {
    const { app, client } = setup();
    const server = createServer((req, res) => {
      Object.defineProperty(req.socket, 'remoteAddress', { value: PUBLIC_IP });
      app(req, res);
    });
    expect((await request(server).get(PATH)).headers['ratelimit-policy']).toContain('q=2;');
    expect([...client.counters.keys()]).toEqual([`${GLOBAL_PREFIX}ip:${PUBLIC_IP}`]);
  });

  it('keeps one bucket per socket address when no proxy is trusted', async () => {
    const { client, ssr, from } = setup(0);
    expect((await ssr()).headers['ratelimit-policy']).toContain('q=2;');
    expect((await from(PUBLIC_IP)).status).toBe(200);
    expect((await from(OTHER_IP)).status).toBe(429);
    expect([...client.counters]).toEqual([[`${GLOBAL_PREFIX}ip:127.0.0.1`, 3]]);
  });

  function setupRoutes() {
    const db = { ...fakeDb(), db: {} as unknown as RootDatabase };
    return buildTestApp({ db, env: { TRUST_PROXY: 1 } });
  }

  it('keeps the certificate limit for ssr requests', async () => {
    const { app } = setupRoutes();
    const verify = () => request(app).get('/api/certificates/bad');
    for (let i = 0; i < CERTIFICATE_VERIFY_RATE_LIMIT; i += 1) {
      expect((await verify()).status).toBe(422);
    }
    expect((await verify()).status).toBe(429);
  });

  it('keeps the auth limit for loopback requests without the header', async () => {
    const { app } = setupRoutes();
    const register = () => request(app).post('/api/auth/register').send({});
    for (let i = 0; i < AUTH_ROUTE_RATE_LIMIT_MAX; i += 1) {
      expect((await register()).status).toBe(422);
    }
    expect((await register()).status).toBe(429);
  });
});
