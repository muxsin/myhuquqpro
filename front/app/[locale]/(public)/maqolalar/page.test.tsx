import type * as NextNavigationModule from 'next/navigation';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type * as ArticleEntityModule from '@/entities/article';
import uzMessages from '@/shared/i18n/messages/uz.json';

const { getArticlesServerMock, setRequestLocaleMock, notFoundMock } = vi.hoisted(() => ({
  getArticlesServerMock: vi.fn(),
  setRequestLocaleMock: vi.fn(),
  notFoundMock: vi.fn(() => {
    throw new Error('NEXT_NOT_FOUND');
  }),
}));

vi.mock('next-intl/server', () => ({
  setRequestLocale: setRequestLocaleMock,
  getTranslations: async ({ namespace }: { namespace: 'articles' | 'nav' }) => {
    const bundle =
      namespace === 'articles'
        ? (uzMessages.articles as Record<string, unknown>)
        : (uzMessages.nav as Record<string, unknown>);
    return (key: string) => {
      const value = bundle[key];
      return typeof value === 'string' ? value : key;
    };
  },
}));

vi.mock('next/navigation', async () => {
  const actual = await vi.importActual<typeof NextNavigationModule>('next/navigation');
  return {
    ...actual,
    notFound: notFoundMock,
  };
});

vi.mock('@/entities/article', async () => {
  const actual = await vi.importActual<typeof ArticleEntityModule>('@/entities/article');
  return {
    ...actual,
    getArticlesServer: getArticlesServerMock,
  };
});

vi.mock('@/views/articles', () => ({
  ArticlesView: ({
    initialData,
    initialCategory,
  }: {
    initialData?: { total: number };
    initialCategory?: string;
  }) => (
    <div
      data-testid="articles-view"
      data-total={String(initialData?.total ?? -1)}
      data-category={initialCategory ?? ''}
    />
  ),
}));

import ArticlesPage, { generateMetadata } from './page';

describe('app/[locale]/(public)/maqolalar/page', () => {
  beforeEach(() => {
    getArticlesServerMock.mockReset();
    setRequestLocaleMock.mockReset();
    notFoundMock.mockClear();
  });

  it('builds metadata and handles unsupported locales', async () => {
    const metadata = await generateMetadata({
      params: Promise.resolve({ locale: 'uz' }),
      searchParams: Promise.resolve({}),
    });
    expect(metadata.title).toBe(uzMessages.articles.metaTitle);
    expect(metadata.description).toBe(uzMessages.articles.metaDescription);

    expect(
      await generateMetadata({
        params: Promise.resolve({ locale: 'de' }),
        searchParams: Promise.resolve({}),
      }),
    ).toEqual({});

    await expect(
      ArticlesPage({
        params: Promise.resolve({ locale: 'de' }),
        searchParams: Promise.resolve({}),
      }),
    ).rejects.toThrow('NEXT_NOT_FOUND');
  });

  it('fetches articles, normalizes category filter, and falls back on fetch error', async () => {
    getArticlesServerMock.mockResolvedValue({ items: [], total: 3, page: 1, size: 12 });
    const element = await ArticlesPage({
      params: Promise.resolve({ locale: 'uz' }),
      searchParams: Promise.resolve({ kategoriya: 'konstitutsiya' }),
    });
    const html = renderToStaticMarkup(element);

    expect(setRequestLocaleMock).toHaveBeenCalledWith('uz');
    expect(html).toContain('data-total="3"');
    expect(html).toContain('data-category="konstitutsiya"');
    expect(html).toContain('BreadcrumbList');

    getArticlesServerMock.mockRejectedValue(new Error('down'));
    const fallbackHtml = renderToStaticMarkup(
      await ArticlesPage({
        params: Promise.resolve({ locale: 'ru' }),
        searchParams: Promise.resolve({}),
      }),
    );
    expect(fallbackHtml).toContain('data-total="-1"');
    expect(fallbackHtml).toContain('data-category="all"');
  });
});
