import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { ApiError, httpClient, resetAuthRefreshState, serverFetch } from './index';

describe('httpClient', () => {
  beforeEach(() => {
    resetAuthRefreshState();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    delete process.env['API_INTERNAL_URL'];
  });

  it('sends credentials include, Accept-Language, and parses valid Zod response', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ id: '1', title: 'Konstitutsiya' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const schema = z.object({ id: z.string(), title: z.string() });
    const result = await httpClient.get('/topics/1', {
      locale: 'ru',
      schema,
      baseUrl: 'https://api.test/api',
    });

    expect(result).toEqual({ id: '1', title: 'Konstitutsiya' });
    expect(fetchMock).toHaveBeenCalledOnce();
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://api.test/api/topics/1');
    expect(init.credentials).toBe('include');
    expect(new Headers(init.headers).get('Accept-Language')).toBe('ru');
  });

  it('rejects malformed payloads with ApiError INVALID_RESPONSE', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response(JSON.stringify({ id: 123 }), { status: 200 })),
    );

    const schema = z.object({ id: z.string() });
    await expect(
      httpClient.get('/topics/1', { schema, baseUrl: 'https://api.test/api' }),
    ).rejects.toMatchObject({
      name: 'ApiError',
      status: 502,
      code: 'INVALID_RESPONSE',
    });
  });

  it('maps API error payloads to ApiError', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            error: {
              code: 'PRO_CODE_INVALID',
              message: 'Invalid code',
              details: { field: 'code' },
            },
          }),
          { status: 422, statusText: 'Unprocessable Entity' },
        ),
      ),
    );

    await expect(
      httpClient.post('/pro/redeem', { code: 'BAD' }, { baseUrl: 'https://api.test/api' }),
    ).rejects.toMatchObject({
      status: 422,
      code: 'PRO_CODE_INVALID',
      message: 'Invalid code',
      details: { field: 'code' },
    });
  });

  it('performs single-flight refresh on concurrent 401 responses and retries once', async () => {
    let attemptsCallCount = 0;
    let refreshCallCount = 0;
    let refreshResponse: Response | undefined;

    const fetchMock = vi.fn().mockImplementation((input: string) => {
      if (input.endsWith('/auth/refresh')) {
        refreshCallCount += 1;
        refreshResponse = new Response(JSON.stringify({ ok: true }), { status: 200 });
        return Promise.resolve(refreshResponse);
      }
      attemptsCallCount += 1;
      if (attemptsCallCount <= 2) {
        return Promise.resolve(
          new Response(JSON.stringify({ error: { code: 'UNAUTHORIZED', message: 'Expired' } }), {
            status: 401,
          }),
        );
      }
      return Promise.resolve(new Response(JSON.stringify({ ok: true }), { status: 200 }));
    });
    vi.stubGlobal('fetch', fetchMock);

    const schema = z.object({ ok: z.boolean() });
    const [first, second] = await Promise.all([
      httpClient.get('/me/a', { schema, baseUrl: 'https://api.test/api' }),
      httpClient.get('/me/b', { schema, baseUrl: 'https://api.test/api' }),
    ]);

    expect(first).toEqual({ ok: true });
    expect(second).toEqual({ ok: true });
    expect(refreshCallCount).toBe(1);
    expect(attemptsCallCount).toBe(4);
    expect(refreshResponse?.bodyUsed).toBe(true);
  });

  it('skips refresh on /auth/login and /auth/refresh and surfaces 401 when refresh fails', async () => {
    let failedRefreshResponse: Response | undefined;
    const fetchMock = vi.fn().mockImplementation((input: string) => {
      if (input.endsWith('/auth/refresh')) {
        failedRefreshResponse = new Response(
          JSON.stringify({ error: { code: 'UNAUTHORIZED', message: 'No refresh token' } }),
          { status: 401 },
        );
        return Promise.resolve(failedRefreshResponse);
      }
      return Promise.resolve(
        new Response(
          JSON.stringify({ error: { code: 'INVALID_CREDENTIALS', message: 'Wrong password' } }),
          { status: 401 },
        ),
      );
    });
    vi.stubGlobal('fetch', fetchMock);

    await expect(
      httpClient.post(
        '/auth/login',
        { email: 'a@b.c', password: 'x' },
        { baseUrl: 'https://api.test/api' },
      ),
    ).rejects.toBeInstanceOf(ApiError);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    await expect(
      httpClient.get('/auth/me', { baseUrl: 'https://api.test/api' }),
    ).rejects.toMatchObject({ status: 401, code: 'INVALID_CREDENTIALS' });
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(failedRefreshResponse?.bodyUsed).toBe(true);
  });

  it('wraps network failures in NETWORK_ERROR', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));

    await expect(
      httpClient.get('/topics', { baseUrl: 'https://api.test/api' }),
    ).rejects.toMatchObject({
      status: 0,
      code: 'NETWORK_ERROR',
      message: 'Failed to fetch',
    });
  });

  it('fetches via serverFetch using API_INTERNAL_URL and next cache options', async () => {
    process.env['API_INTERNAL_URL'] = 'http://127.0.0.1:4555/api';
    const fetchMock = vi
      .fn()
      .mockResolvedValue(new Response(JSON.stringify([{ id: 't1' }]), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    const data = await serverFetch('/topics', {
      locale: 'en',
      revalidate: 300,
      tags: ['topics'],
      schema: z.array(z.object({ id: z.string() })),
    });

    expect(data).toEqual([{ id: 't1' }]);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit & { next?: unknown }];
    expect(url).toBe('http://127.0.0.1:4555/api/topics');
    expect(new Headers(init.headers).get('Accept-Language')).toBe('en');
    expect(init.next).toEqual({ revalidate: 300, tags: ['topics'] });
  });

  it('sends only Accept and Accept-Language on a cached serverFetch', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response('[]', { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    await serverFetch('/topics', { locale: 'ru', revalidate: 300, tags: ['topics'] });

    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect([...new Headers(init.headers).keys()]).toEqual(['accept', 'accept-language']);
  });
});
