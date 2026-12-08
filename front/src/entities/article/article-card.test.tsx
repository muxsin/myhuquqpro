import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, renderHook, screen, waitFor } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetAuthRefreshState } from '@/shared/api';
import {
  ARTICLES_CACHE_TAG,
  ARTICLES_FETCH_SIZE,
  ARTICLES_REVALIDATE_SECONDS,
} from '@/shared/config';
import uzMessages from '@/shared/i18n/messages/uz.json';
import {
  ArticleCard,
  ArticleDetailResponseSchema,
  ArticleListResponseSchema,
  ArticleMeta,
  CategoryBadge,
  getArticleBySlugServer,
  getArticles,
  getArticlesServer,
  useArticles,
  type ArticleCardDto,
} from './index';

const sampleCard: ArticleCardDto = {
  id: 'art-1',
  legacyId: 'art1',
  slug: 'milliy-sertifikat-strategiyasi',
  category: 'milliy-sertifikat',
  relatedTopicId: 'konstitutsiya',
  title: 'Milliy sertifikat imtihoniga tayyorlanish',
  summary: 'Imtihon tuzilishi, vaqtni taqsimlash va muhim mavzular boʻyicha qoʻllanma.',
  authorName: 'Nodirbek Jalilov',
  publishedAt: '2026-02-15T10:00:00.000Z',
  updatedAt: '2026-02-16T10:00:00.000Z',
  readingMinutes: 7,
  contentLocale: 'uz',
};

function renderWithIntl(ui: ReactNode) {
  return render(
    <NextIntlClientProvider locale="uz" messages={uzMessages}>
      {ui}
    </NextIntlClientProvider>,
  );
}

describe('entities/article', () => {
  beforeEach(() => {
    resetAuthRefreshState();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    delete process.env['API_INTERNAL_URL'];
  });

  it('validates list and detail schemas', () => {
    expect(
      ArticleListResponseSchema.parse({
        items: [sampleCard],
        page: 1,
        size: 50,
        total: 1,
      }),
    ).toEqual({
      items: [sampleCard],
      page: 1,
      size: 50,
      total: 1,
    });

    expect(
      ArticleDetailResponseSchema.parse({
        article: {
          ...sampleCard,
          html: '<h2 id="kirish">Kirish</h2><p>Matn</p>',
          toc: [{ id: 'kirish', text: 'Kirish', level: 2 }],
        },
        related: [],
      }),
    ).toBeDefined();
  });

  it('fetches articles via getArticles, getArticlesServer, and getArticleBySlugServer', async () => {
    process.env['API_INTERNAL_URL'] = 'http://127.0.0.1:4555/api';
    const listPayload = JSON.stringify({
      items: [sampleCard],
      page: 1,
      size: ARTICLES_FETCH_SIZE,
      total: 1,
    });
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(listPayload, { status: 200, headers: { 'Content-Type': 'application/json' } }),
      )
      .mockResolvedValueOnce(
        new Response(listPayload, { status: 200, headers: { 'Content-Type': 'application/json' } }),
      );
    vi.stubGlobal('fetch', fetchMock);

    await getArticles({ locale: 'uz', category: 'konstitutsiya', page: 2, size: 10 });
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/articles?category=konstitutsiya&page=2&size=10&locale=uz',
      expect.objectContaining({ method: 'GET' }),
    );

    await getArticlesServer({ locale: 'ru' });
    expect(fetchMock).toHaveBeenLastCalledWith(
      `http://127.0.0.1:4555/api/articles?size=${ARTICLES_FETCH_SIZE}&locale=ru`,
      expect.objectContaining({
        next: {
          revalidate: ARTICLES_REVALIDATE_SECONDS,
          tags: [ARTICLES_CACHE_TAG],
        },
      }),
    );

    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          article: { ...sampleCard, html: '<p>Body</p>', toc: [] },
          related: [],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    await getArticleBySlugServer(sampleCard.slug, { locale: 'en' });
    expect(fetchMock).toHaveBeenLastCalledWith(
      `http://127.0.0.1:4555/api/articles/${sampleCard.slug}?locale=en`,
      expect.objectContaining({
        next: {
          revalidate: ARTICLES_REVALIDATE_SECONDS,
          tags: [ARTICLES_CACHE_TAG, `article:${sampleCard.slug}`],
        },
      }),
    );
  });

  it('provides useArticles hook with initialData support', async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const wrapper = ({ children }: { children: ReactNode }) => (
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
      </NextIntlClientProvider>
    );

    const { result } = renderHook(
      () =>
        useArticles({
          initialData: { items: [sampleCard], page: 1, size: 50, total: 1 },
        }),
      { wrapper },
    );

    await waitFor(() => expect(result.current.items).toHaveLength(1));
    expect(result.current.total).toBe(1);
  });

  it('renders ArticleCard, CategoryBadge, and ArticleMeta', () => {
    renderWithIntl(
      <>
        <CategoryBadge category="milliy-sertifikat" />
        <ArticleMeta
          authorName={sampleCard.authorName}
          publishedAt={sampleCard.publishedAt}
          readingMinutes={sampleCard.readingMinutes}
        />
        <ArticleCard article={sampleCard} />
      </>,
    );

    expect(screen.getAllByText('Milliy sertifikat').length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText('Nodirbek Jalilov').length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText('15.02.2026').length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText('7 daqiqa').length).toBeGreaterThanOrEqual(2);
    expect(
      screen.getByRole('link', { name: /Milliy sertifikat imtihoniga tayyorlanish/i }),
    ).toHaveAttribute('href', `/maqolalar/${sampleCard.slug}`);
  });
});
