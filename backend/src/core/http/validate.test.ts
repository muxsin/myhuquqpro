import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { captureLogger } from '../../../tests/helpers/capture-logger.js';
import { errorBody } from '../../../tests/helpers/http.js';
import { createErrorHandler } from './error-handler.js';
import { validate } from './validate.js';

function buildApp() {
  const app = express();
  app.use(express.json());
  app.post(
    '/items/:id',
    validate({
      params: z.object({ id: z.uuid() }),
      query: z.object({ page: z.coerce.number().int().min(1).default(1) }),
      body: z.object({ title: z.string().min(1).max(20) }),
    }),
    (req, res) => {
      res.json({ params: req.params, query: req.query, body: req.body as unknown });
    },
  );
  app.get('/plain', validate({}), (_req, res) => {
    res.json({ ok: true });
  });
  app.use(createErrorHandler(captureLogger().logger));
  return app;
}

const id = '0193a6f4-6c2e-7b3a-9c1d-2f4e5a6b7c8d';

describe('validate', () => {
  it('passes parsed values and strips unknown fields', async () => {
    const res = await request(buildApp())
      .post(`/items/${id}?page=3&extra=1`)
      .send({ title: 'Civil law', role: 'admin' });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ params: { id }, query: { page: 3 }, body: { title: 'Civil law' } });
  });

  it('applies defaults', async () => {
    const res = await request(buildApp()).post(`/items/${id}`).send({ title: 'x' });
    expect(res.body).toMatchObject({ query: { page: 1 } });
  });

  it('returns 422 with every issue and its location', async () => {
    const res = await request(buildApp())
      .post('/items/not-a-uuid?page=0')
      .send({ title: 'x'.repeat(21) });
    expect(res.status).toBe(422);
    const { error } = errorBody(res);
    expect(error.code).toBe('VALIDATION_ERROR');
    const locations = (error.details as { location: string; path: string }[]).map(
      (d) => `${d.location}:${d.path}`,
    );
    expect(locations).toEqual(['params:id', 'query:page', 'body:title']);
  });

  it('rejects a missing body', async () => {
    const res = await request(buildApp()).post(`/items/${id}`);
    expect(res.status).toBe(422);
  });

  it('treats sql-looking input as plain data', async () => {
    const res = await request(buildApp()).post(`/items/${id}`).send({ title: "' OR 1=1; --" });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ body: { title: "' OR 1=1; --" } });
  });

  it('is a no-op without schemas', async () => {
    const res = await request(buildApp()).get('/plain?x=1');
    expect(res.status).toBe(200);
  });
});
