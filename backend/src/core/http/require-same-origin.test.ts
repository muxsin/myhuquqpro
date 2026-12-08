import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { captureLogger } from '../../../tests/helpers/capture-logger.js';
import { errorBody } from '../../../tests/helpers/http.js';
import { createErrorHandler } from './error-handler.js';
import { createRequireSameOrigin } from './require-same-origin.js';

function buildApp(appUrl = 'https://myhuquqpro.uz') {
  const app = express();
  app.post('/admin/write', createRequireSameOrigin(appUrl), (_req, res) => {
    res.json({ ok: true });
  });
  app.use(createErrorHandler(captureLogger().logger));
  return app;
}

describe('createRequireSameOrigin', () => {
  it('allows matching Origin', async () => {
    const res = await request(buildApp())
      .post('/admin/write')
      .set('Origin', 'https://myhuquqpro.uz');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true });
  });

  it('normalizes trailing slash on appUrl and default ports', async () => {
    const app = buildApp('https://myhuquqpro.uz/');
    const res = await request(app).post('/admin/write').set('Origin', 'https://myhuquqpro.uz:443');
    expect(res.status).toBe(200);
  });

  it('rejects missing Origin with 403 FORBIDDEN', async () => {
    const res = await request(buildApp()).post('/admin/write');
    expect(res.status).toBe(403);
    expect(errorBody(res).error.code).toBe('FORBIDDEN');
  });

  it('rejects Origin "null" with 403 FORBIDDEN', async () => {
    const res = await request(buildApp()).post('/admin/write').set('Origin', 'null');
    expect(res.status).toBe(403);
    expect(errorBody(res).error.code).toBe('FORBIDDEN');
  });

  it('rejects prefix spoof Origin with 403 FORBIDDEN', async () => {
    const res = await request(buildApp())
      .post('/admin/write')
      .set('Origin', 'https://myhuquqpro.uz.evil.com');
    expect(res.status).toBe(403);
    expect(errorBody(res).error.code).toBe('FORBIDDEN');
  });

  it('rejects wrong port with 403 FORBIDDEN', async () => {
    const res = await request(buildApp('http://localhost:3000'))
      .post('/admin/write')
      .set('Origin', 'http://localhost:3001');
    expect(res.status).toBe(403);
    expect(errorBody(res).error.code).toBe('FORBIDDEN');
  });

  it('rejects wrong scheme with 403 FORBIDDEN', async () => {
    const res = await request(buildApp('https://myhuquqpro.uz'))
      .post('/admin/write')
      .set('Origin', 'http://myhuquqpro.uz');
    expect(res.status).toBe(403);
    expect(errorBody(res).error.code).toBe('FORBIDDEN');
  });

  it('rejects opaque Origin with "null" URL origin', async () => {
    const res = await request(buildApp()).post('/admin/write').set('Origin', 'data:text/html,test');
    expect(res.status).toBe(403);
    expect(errorBody(res).error.code).toBe('FORBIDDEN');
  });
});
