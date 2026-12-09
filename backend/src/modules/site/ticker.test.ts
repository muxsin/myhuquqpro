import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { captureLogger, LEVEL } from '../../../tests/helpers/capture-logger.js';
import { fakeDb } from '../../../tests/helpers/fake-db.js';
import { FakeRedisClient, fakeRedisHandle } from '../../../tests/helpers/fake-redis.js';
import { errorBody } from '../../../tests/helpers/http.js';
import { buildTestApp } from '../../../tests/helpers/test-app.js';
import { TICKER_CACHE_KEY, TICKER_CACHE_TTL_SECONDS } from '../../core/config/constants.js';
import { DEFAULT_TICKER_LINES } from '../../core/config/site.js';
import type { RootDatabase } from '../../core/db/tx.js';
import { normalizeTickerSetting, parseTickerLine, sanitizeTickerUrl } from './ticker.lib.js';
import { publicTickerResponseSchema } from './ticker.schema.js';
import { createTickerService, invalidateTickerCache } from './ticker.service.js';

function makeTickerDb(value: unknown) {
  const rows = value === undefined ? [] : [{ value }];
  const where = vi.fn().mockResolvedValue(rows);
  const from = vi.fn().mockReturnValue({ where });
  const select = vi.fn().mockReturnValue({ from });
  return { select } as unknown as RootDatabase;
}

describe('ticker.lib (unit)', () => {
  it('sanitizes urls for https and optional http while rejecting unsafe schemes', () => {
    expect(sanitizeTickerUrl('https://lex.uz')).toBe('https://lex.uz');
    expect(sanitizeTickerUrl('http://lex.uz')).toBeNull();
    expect(sanitizeTickerUrl('http://lex.uz', { allowHttp: true })).toBe('http://lex.uz');
    expect(sanitizeTickerUrl('https://t.me/Nodirbek_Jalilov', { allowHttp: true })).toBe(
      'https://t.me/Nodirbek_Jalilov',
    );
    for (const unsafe of [
      null,
      undefined,
      '',
      '   ',
      'javascript:alert(1)',
      'data:text/html,<script>alert(1)</script>',
      '//evil.example',
      'https://',
      'https://user:pw@evil.example',
    ]) {
      expect(sanitizeTickerUrl(unsafe, { allowHttp: true })).toBeNull();
    }
  });

  it('parses legacy string and object ticker lines safely', () => {
    expect(parseTickerLine('x | javascript:alert(1)')).toEqual({
      text: { uz: 'x' },
      url: null,
    });
    expect(parseTickerLine('Yangilik | http://lex.uz')).toEqual({
      text: { uz: 'Yangilik' },
      url: 'http://lex.uz',
    });
    expect(parseTickerLine('Yangilik | https://lex.uz')).toEqual({
      text: { uz: 'Yangilik' },
      url: 'https://lex.uz',
    });
    expect(parseTickerLine('<img src=x onerror=alert(1)>')).toEqual({
      text: { uz: '<img src=x onerror=alert(1)>' },
      url: null,
    });
    expect(
      parseTickerLine({
        text: { uz: '<img src=x onerror=alert(1)>', ru: 'Текст' },
        url: 'http://lex.uz',
      }),
    ).toEqual({
      text: { uz: '<img src=x onerror=alert(1)>', ru: 'Текст' },
      url: 'http://lex.uz',
    });
    expect(
      parseTickerLine({
        text: { uz: 'Bad url' },
        url: 'javascript:alert(1)',
      }),
    ).toEqual({
      text: { uz: 'Bad url' },
      url: null,
    });
    expect(parseTickerLine('   ')).toBeNull();
    expect(parseTickerLine('  | https://lex.uz')).toBeNull();
    expect(parseTickerLine({ text: { ru: 'no uz' } })).toBeNull();
  });

  it('normalizes ticker settings with defaults when undefined and respects fallbackWhenEmpty', () => {
    const defaults = normalizeTickerSetting(undefined);
    expect(defaults.lines).toHaveLength(DEFAULT_TICKER_LINES.length);

    expect(normalizeTickerSetting({ lines: [] }, { fallbackWhenEmpty: false })).toEqual({
      lines: [],
    });
    expect(normalizeTickerSetting({ lines: [] }, { fallbackWhenEmpty: true }).lines).toHaveLength(
      DEFAULT_TICKER_LINES.length,
    );

    expect(
      normalizeTickerSetting(
        {
          lines: [
            'x | javascript:alert(1)',
            { text: { uz: '<img src=x onerror=alert(1)>' }, url: 'http://lex.uz' },
            '   ',
          ],
        },
        { fallbackWhenEmpty: false },
      ),
    ).toEqual({
      lines: [
        { text: { uz: 'x' }, url: null },
        { text: { uz: '<img src=x onerror=alert(1)>' }, url: 'http://lex.uz' },
      ],
    });
  });
});

describe('ticker service (unit)', () => {
  it('returns cached ticker on Redis hit without querying Postgres', async () => {
    const client = new FakeRedisClient();
    const cached = {
      lines: [{ text: { uz: 'Cached line' }, url: 'https://lex.uz' }],
    };
    client.values.set(TICKER_CACHE_KEY, JSON.stringify(cached));

    const db = makeTickerDb(undefined);
    const { logger } = captureLogger();
    const service = createTickerService({
      db,
      redis: fakeRedisHandle(client, true),
      logger,
    });

    const result = await service.getTicker();
    expect(result).toEqual(cached);
    expect((db as unknown as { select: ReturnType<typeof vi.fn> }).select).not.toHaveBeenCalled();
    expect(client.calls).toEqual([`get:${TICKER_CACHE_KEY}`]);
  });

  it('populates Redis cache on miss with 300s TTL and supports invalidation', async () => {
    const db = makeTickerDb({
      lines: ['x | javascript:alert(1)', { text: { uz: 'Http link' }, url: 'http://lex.uz' }],
    });
    const client = new FakeRedisClient();
    const { logger } = captureLogger();
    const redis = fakeRedisHandle(client, true);
    const service = createTickerService({ db, redis, logger });

    const result = await service.getTicker();
    expect(publicTickerResponseSchema.parse(result)).toEqual({
      lines: [
        { text: { uz: 'x' }, url: null },
        { text: { uz: 'Http link' }, url: 'http://lex.uz' },
      ],
    });
    expect(client.ttlExArgs.get(TICKER_CACHE_KEY)).toBe(TICKER_CACHE_TTL_SECONDS);

    await invalidateTickerCache({ redis, logger });
    expect(client.values.has(TICKER_CACHE_KEY)).toBe(false);
  });

  it('falls back to Postgres when Redis hangs, fails, or holds corrupt JSON', async () => {
    const db = makeTickerDb({
      lines: [{ text: { uz: 'Fallback line' }, url: null }],
    });
    const client = new FakeRedisClient();
    client.mode = 'hang';
    const { logger, lines } = captureLogger();
    const service = createTickerService({
      db,
      redis: fakeRedisHandle(client, true),
      logger,
      cacheTimeoutMs: 15,
    });

    const expected = { lines: [{ text: { uz: 'Fallback line' }, url: null }] };
    await expect(service.getTicker()).resolves.toEqual(expected);

    client.mode = 'fail';
    await expect(service.getTicker()).resolves.toEqual(expected);

    client.mode = 'ok';
    client.values.set(TICKER_CACHE_KEY, JSON.stringify({ lines: 'bad' }));
    await expect(service.getTicker()).resolves.toEqual(expected);
    expect(lines.some((l) => l.level === LEVEL.warn)).toBe(true);
  });
});

describe('GET /api/ticker route (unit)', () => {
  it('returns validated ticker payload and 404 on unknown sub-route', async () => {
    const client = new FakeRedisClient();
    client.values.set(
      TICKER_CACHE_KEY,
      JSON.stringify({ lines: [{ text: { uz: 'Line 1' }, url: null }] }),
    );
    const { app } = buildTestApp({
      redis: fakeRedisHandle(client, true),
      db: { ...fakeDb(), db: makeTickerDb(undefined) },
    });

    const res = await request(app).get('/api/ticker?ignored=1');
    expect(res.status).toBe(200);
    expect(publicTickerResponseSchema.parse(res.body)).toEqual({
      lines: [{ text: { uz: 'Line 1' }, url: null }],
    });

    const notFoundRes = await request(app).get('/api/ticker/unknown');
    expect(notFoundRes.status).toBe(404);
    expect(errorBody(notFoundRes).error.code).toBe('NOT_FOUND');
  });
});
