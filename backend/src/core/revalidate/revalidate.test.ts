import { describe, expect, it, vi } from 'vitest';
import { captureLogger, LEVEL } from '../../../tests/helpers/capture-logger.js';
import { REVALIDATE_SECRET_HEADER } from '../config/constants.js';
import { createRevalidator } from './revalidate.js';
import type { FetchLike } from './revalidate.js';

const REVALIDATE_URL = 'http://127.0.0.1:3000/api/revalidate';
const REVALIDATE_SECRET = 'super-secret-revalidate-token';

describe('createRevalidator', () => {
  it('is a no-op when url or secret is unset or tags are empty', async () => {
    const fetchSpy = vi.fn<FetchLike>();
    const { logger } = captureLogger();

    await createRevalidator({
      url: undefined,
      secret: REVALIDATE_SECRET,
      logger,
      fetchImpl: fetchSpy,
    }).revalidateTags(['articles']);

    await createRevalidator({
      url: REVALIDATE_URL,
      secret: undefined,
      logger,
      fetchImpl: fetchSpy,
    }).revalidateTags(['articles']);

    await createRevalidator({
      url: REVALIDATE_URL,
      secret: REVALIDATE_SECRET,
      logger,
      fetchImpl: fetchSpy,
    }).revalidateTags(['', '   ']);

    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('deduplicates non-empty tags and sends POST with secret header and timeout signal', async () => {
    const fetchSpy = vi.fn<FetchLike>().mockResolvedValue(new Response(null, { status: 200 }));
    const { logger, lines } = captureLogger();
    const revalidator = createRevalidator({
      url: REVALIDATE_URL,
      secret: REVALIDATE_SECRET,
      logger,
      fetchImpl: fetchSpy,
    });

    await revalidator.revalidateTags([
      'articles',
      'article:konstitutsiya',
      'articles',
      '  sitemap  ',
      '',
    ]);

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const [calledUrl, init] = fetchSpy.mock.calls[0]!;
    expect(calledUrl).toBe(REVALIDATE_URL);
    expect(init.method).toBe('POST');
    expect(init.headers['Content-Type']).toBe('application/json');
    expect(init.headers[REVALIDATE_SECRET_HEADER]).toBe(REVALIDATE_SECRET);
    expect(JSON.parse(init.body)).toEqual({
      tags: ['articles', 'article:konstitutsiya', 'sitemap'],
    });
    expect(init.signal).toBeInstanceOf(AbortSignal);
    expect(lines).toEqual([]);
  });

  it('retries once on non-2xx response and succeeds without error log', async () => {
    const fetchSpy = vi
      .fn<FetchLike>()
      .mockResolvedValueOnce(new Response('busy', { status: 503 }))
      .mockResolvedValueOnce(new Response(null, { status: 204 }));
    const { logger, lines } = captureLogger();
    const revalidator = createRevalidator({
      url: REVALIDATE_URL,
      secret: REVALIDATE_SECRET,
      logger,
      fetchImpl: fetchSpy,
      retryDelayMs: 1,
    });

    await revalidator.revalidateTags(['articles']);

    expect(fetchSpy).toHaveBeenCalledTimes(2);
    expect(lines).toEqual([]);
  });

  it('retries once on network error and succeeds without error log', async () => {
    const fetchSpy = vi
      .fn<FetchLike>()
      .mockRejectedValueOnce(new Error('ECONNREFUSED'))
      .mockResolvedValueOnce(new Response(null, { status: 200 }));
    const { logger, lines } = captureLogger();
    const revalidator = createRevalidator({
      url: REVALIDATE_URL,
      secret: REVALIDATE_SECRET,
      logger,
      fetchImpl: fetchSpy,
      retryDelayMs: 1,
    });

    await revalidator.revalidateTags(['articles']);

    expect(fetchSpy).toHaveBeenCalledTimes(2);
    expect(lines).toEqual([]);
  });

  it('logs error without leaking secret and resolves when retries are exhausted', async () => {
    const fetchSpy = vi.fn<FetchLike>().mockResolvedValue(new Response('bad', { status: 500 }));
    const { logger, lines, raw } = captureLogger();
    const revalidator = createRevalidator({
      url: REVALIDATE_URL,
      secret: REVALIDATE_SECRET,
      logger,
      fetchImpl: fetchSpy,
      maxRetries: 1,
      retryDelayMs: 1,
    });

    await expect(revalidator.revalidateTags(['articles', 'sitemap'])).resolves.toBeUndefined();

    expect(fetchSpy).toHaveBeenCalledTimes(2);
    const errors = lines.filter((line) => line.level === LEVEL.error);
    expect(errors).toHaveLength(1);
    expect(errors[0]).toMatchObject({
      msg: 'front cache revalidation failed',
      url: REVALIDATE_URL,
      tags: ['articles', 'sitemap'],
    });
    expect(raw.join('')).not.toContain(REVALIDATE_SECRET);
  });

  it('aborts slow requests via AbortSignal.timeout and resolves after retry', async () => {
    const fetchSpy = vi.fn<FetchLike>((_url, init) => {
      return new Promise((_resolve, reject) => {
        init.signal.addEventListener(
          'abort',
          () => {
            reject(new Error('The operation timed out'));
          },
          { once: true },
        );
      });
    });
    const { logger, lines, raw } = captureLogger();
    const revalidator = createRevalidator({
      url: REVALIDATE_URL,
      secret: REVALIDATE_SECRET,
      logger,
      fetchImpl: fetchSpy,
      timeoutMs: 15,
      maxRetries: 1,
      retryDelayMs: 1,
    });

    await expect(revalidator.revalidateTags(['articles'])).resolves.toBeUndefined();

    expect(fetchSpy).toHaveBeenCalledTimes(2);
    expect(lines.filter((line) => line.level === LEVEL.error)).toHaveLength(1);
    expect(raw.join('')).not.toContain(REVALIDATE_SECRET);
  });
});
