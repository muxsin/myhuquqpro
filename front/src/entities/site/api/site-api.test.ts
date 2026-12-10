import { beforeEach, describe, expect, it, vi } from 'vitest';
import type * as SharedApiModule from '@/shared/api';
import { LANDING_SLUGS } from '@/shared/config';
import { getLandingPage, getLandingPageServer, getLandingPagesServer } from './get-landing';
import { getTicker, getTickerServer } from './get-ticker';

const { httpGetMock, serverFetchMock } = vi.hoisted(() => ({
  httpGetMock: vi.fn(),
  serverFetchMock: vi.fn(),
}));

vi.mock('@/shared/api', async () => {
  const actual = await vi.importActual<typeof SharedApiModule>('@/shared/api');
  return {
    ...actual,
    httpClient: {
      ...actual.httpClient,
      get: httpGetMock,
    },
    serverFetch: serverFetchMock,
  };
});

describe('entities/site api', () => {
  beforeEach(() => {
    httpGetMock.mockReset();
    serverFetchMock.mockReset();
  });

  it('calls httpClient.get for getLandingPage and getTicker', async () => {
    const slug = LANDING_SLUGS[0];
    httpGetMock.mockResolvedValue({ item: { slug } });
    const controller = new AbortController();

    await getLandingPage(slug, { signal: controller.signal });
    expect(httpGetMock).toHaveBeenCalledWith(
      `/landing/${encodeURIComponent(slug)}`,
      expect.objectContaining({ signal: controller.signal }),
    );

    httpGetMock.mockResolvedValue({ lines: [] });
    await getTicker();
    expect(httpGetMock).toHaveBeenCalledWith(
      '/ticker',
      expect.objectContaining({ signal: undefined }),
    );
  });

  it('calls serverFetch with cache tags and revalidate options for landing and ticker server loaders', async () => {
    const slug = LANDING_SLUGS[0];
    serverFetchMock.mockResolvedValue({ item: { slug } });

    await getLandingPageServer(slug, { locale: 'ru' });
    expect(serverFetchMock).toHaveBeenCalledWith(
      `/landing/${encodeURIComponent(slug)}`,
      expect.objectContaining({
        locale: 'ru',
        tags: [`landing:${slug}`],
      }),
    );

    await getLandingPageServer(slug, { revalidate: false });
    expect(serverFetchMock).toHaveBeenLastCalledWith(
      `/landing/${encodeURIComponent(slug)}`,
      expect.objectContaining({ revalidate: false }),
    );

    serverFetchMock.mockResolvedValue({ items: [] });
    await getLandingPagesServer({ locale: 'en' });
    expect(serverFetchMock).toHaveBeenLastCalledWith(
      '/landing',
      expect.objectContaining({
        locale: 'en',
        tags: ['sitemap'],
      }),
    );

    await getLandingPagesServer({ revalidate: 60 });
    expect(serverFetchMock).toHaveBeenLastCalledWith(
      '/landing',
      expect.objectContaining({ revalidate: 60 }),
    );

    serverFetchMock.mockResolvedValue({ lines: [] });
    await getTickerServer({ locale: 'uz' });
    expect(serverFetchMock).toHaveBeenLastCalledWith(
      '/ticker',
      expect.objectContaining({
        locale: 'uz',
        tags: ['ticker'],
      }),
    );

    await getTickerServer({ revalidate: false });
    expect(serverFetchMock).toHaveBeenLastCalledWith(
      '/ticker',
      expect.objectContaining({ revalidate: false }),
    );
  });
});
