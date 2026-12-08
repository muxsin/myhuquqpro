import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const revalidateTagMock = vi.fn();

vi.mock('next/cache', () => ({
  revalidateTag: revalidateTagMock,
}));

const { POST } = await import('./route');

function createRequest(body: unknown, secret?: string) {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (secret !== undefined) {
    headers['x-revalidate-secret'] = secret;
  }

  return new NextRequest('http://127.0.0.1:3000/api/revalidate', {
    method: 'POST',
    headers,
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
}

describe('POST /api/revalidate', () => {
  beforeEach(() => {
    revalidateTagMock.mockReset();
    process.env['REVALIDATE_SECRET'] = 'super-secret-value';
  });

  afterEach(() => {
    delete process.env['REVALIDATE_SECRET'];
  });

  it('returns 401 when secret is missing or wrong or unset in env', async () => {
    const missingRes = await POST(createRequest({ tags: ['topics'] }));
    expect(missingRes.status).toBe(401);

    const wrongRes = await POST(createRequest({ tags: ['topics'] }, 'wrong-secret'));
    expect(wrongRes.status).toBe(401);

    delete process.env['REVALIDATE_SECRET'];
    const unsetRes = await POST(createRequest({ tags: ['topics'] }, 'super-secret-value'));
    expect(unsetRes.status).toBe(401);
    expect(revalidateTagMock).not.toHaveBeenCalled();
  });

  it('returns 422 for invalid JSON or malformed payload', async () => {
    const badJson = await POST(createRequest('{bad json', 'super-secret-value'));
    expect(badJson.status).toBe(422);

    const emptyTags = await POST(createRequest({ tags: [] }, 'super-secret-value'));
    expect(emptyTags.status).toBe(422);

    const extraKey = await POST(
      createRequest({ tags: ['topics'], extra: true }, 'super-secret-value'),
    );
    expect(extraKey.status).toBe(422);
    expect(revalidateTagMock).not.toHaveBeenCalled();
  });

  it('revalidates unique tags and returns 200', async () => {
    const res = await POST(
      createRequest({ tags: ['topics', 'articles', 'topics'] }, 'super-secret-value'),
    );

    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual({
      revalidated: true,
      tags: ['topics', 'articles'],
    });
    expect(revalidateTagMock).toHaveBeenCalledTimes(2);
    expect(revalidateTagMock).toHaveBeenNthCalledWith(1, 'topics', { expire: 0 });
    expect(revalidateTagMock).toHaveBeenNthCalledWith(2, 'articles', { expire: 0 });
  });
});
