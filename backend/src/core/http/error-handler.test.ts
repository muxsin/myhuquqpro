import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { captureLogger, LEVEL } from '../../../tests/helpers/capture-logger.js';
import { AppError, ERROR_STATUS, toErrorBody } from './app-error.js';
import { createErrorHandler, toAppError } from './error-handler.js';

function appThrowing(error: unknown) {
  const captured = captureLogger();
  const app = express();
  app.get('/boom', () => {
    throw error;
  });
  app.get('/async', async () => {
    await Promise.resolve();
    throw error;
  });
  app.get('/x/:id', (_req, res) => {
    res.json({ ok: true });
  });
  app.get('/sent', (_req, res) => {
    res.status(200).write('partial');
    throw new Error('after headers');
  });
  app.use(createErrorHandler(captured.logger));
  return { app, ...captured };
}

describe('AppError', () => {
  it('maps every code to its status', () => {
    for (const [code, status] of Object.entries(ERROR_STATUS)) {
      expect(new AppError(code as keyof typeof ERROR_STATUS, 'x').status).toBe(status);
    }
  });

  it('includes details only when present', () => {
    expect(toErrorBody(new AppError('CONFLICT', 'Taken'))).toEqual({
      error: { code: 'CONFLICT', message: 'Taken' },
    });
    expect(toErrorBody(new AppError('CONFLICT', 'Taken', { field: 'email' }))).toEqual({
      error: { code: 'CONFLICT', message: 'Taken', details: { field: 'email' } },
    });
  });
});

describe('toAppError', () => {
  it('maps body parser errors', () => {
    expect(toAppError({ type: 'entity.too.large', status: 413 })?.code).toBe('PAYLOAD_TOO_LARGE');
    expect(toAppError({ type: 'entity.parse.failed', status: 400 })?.code).toBe('BAD_REQUEST');
    expect(toAppError({ type: 'encoding.unsupported' })?.code).toBe('UNSUPPORTED_MEDIA_TYPE');
    expect(toAppError({ type: 'charset.unsupported' })?.code).toBe('UNSUPPORTED_MEDIA_TYPE');
  });

  it('maps any 4xx status or statusCode to a generic bad request', () => {
    expect(toAppError({ type: 'request.aborted', status: 400 })?.code).toBe('BAD_REQUEST');
    expect(toAppError({ status: 404, expose: false })?.code).toBe('BAD_REQUEST');
    expect(toAppError({ statusCode: 400 })?.code).toBe('BAD_REQUEST');
    expect(toAppError({ statusCode: 499 })?.status).toBe(400);
  });

  it('leaves unknown and server errors unmapped', () => {
    expect(toAppError(new Error('x'))).toBeUndefined();
    expect(toAppError({ status: 500, expose: true })).toBeUndefined();
    expect(toAppError({ statusCode: 503 })).toBeUndefined();
    expect(toAppError({ status: '400' })).toBeUndefined();
    expect(toAppError({ status: 399 })).toBeUndefined();
    expect(toAppError('string error')).toBeUndefined();
    expect(toAppError(null)).toBeUndefined();
  });
});

describe('error handler', () => {
  it('sends the AppError status and body without logging client errors', async () => {
    const { app, lines } = appThrowing(new AppError('CONFLICT', 'Already exists'));
    const res = await request(app).get('/boom');
    expect(res.status).toBe(409);
    expect(res.body).toEqual({ error: { code: 'CONFLICT', message: 'Already exists' } });
    expect(lines.filter((l) => l.level >= LEVEL.error)).toHaveLength(0);
  });

  it('logs AppErrors with a server status', async () => {
    const { app, lines } = appThrowing(new AppError('SERVICE_UNAVAILABLE', 'Down'));
    const res = await request(app).get('/boom');
    expect(res.status).toBe(503);
    expect(lines.some((l) => l.level === LEVEL.error && l.msg === 'request failed')).toBe(true);
  });

  it('hides unknown errors behind a generic 500 and logs them', async () => {
    const { app, lines } = appThrowing(new Error('db password is hunter2'));
    const res = await request(app).get('/async');
    expect(res.status).toBe(500);
    expect(res.body).toEqual({
      error: { code: 'INTERNAL', message: 'Something went wrong. Try again later.' },
    });
    expect(JSON.stringify(res.body)).not.toContain('hunter2');
    const logged = lines.find((l) => l.msg === 'unhandled error');
    expect(logged?.level).toBe(LEVEL.error);
  });

  it('answers a malformed path parameter with 400, not 500', async () => {
    const { app, lines } = appThrowing(new Error('unused'));
    const res = await request(app).get('/x/%ZZ');
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: { code: 'BAD_REQUEST', message: 'Bad request' } });
    expect(lines.filter((l) => l.level >= LEVEL.error)).toHaveLength(0);
  });

  it('delegates to express when headers are already sent', async () => {
    const { app } = appThrowing(new Error('unused'));
    await expect(request(app).get('/sent')).rejects.toThrow('aborted');
  });
});
