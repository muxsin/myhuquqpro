import type * as NextNavigationModule from 'next/navigation';
import type * as ReactModule from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type * as ArticleEntityModule from '@/entities/article';
import { ApiError } from '@/shared/api';

const { setRequestLocaleMock, notFoundMock, getArticleBySlugServerMock } = vi.hoisted(() => ({
  setRequestLocaleMock: vi.fn(),
  notFoundMock: vi.fn(() => {
    throw new Error('NEXT_NOT_FOUND');
  }),
  getArticleBySlugServerMock: vi.fn(),
}));

vi.mock('react', async (importOriginal) => {
  const actual = await importOriginal<typeof ReactModule>();
  return {
    ...actual,
    cache: <T extends (...args: never[]) => unknown>(fn: T) => fn,
  };
});

vi.mock('next-intl/server', () => ({
  getTranslations: vi.fn().mockResolvedValue((key: string) => key),
  setRequestLocale: setRequestLocaleMock,
}));

vi.mock('next/navigation', async (importOriginal) => {
  const actual = await importOriginal<typeof NextNavigationModule>();
  return {
    ...actual,
    notFound: notFoundMock,
  };
});

vi.mock('@/entities/article', async (importOriginal) => {
  const actual = await importOriginal<typeof ArticleEntityModule>();
  return {
    ...actual,
    getArticleBySlugServer: getArticleBySlugServerMock,
  };
});

vi.mock('@/views/article', () => ({
  ArticleView: ({ article, related }: { article: unknown; related: unknown }) => ({
    article,
    related,
  }),
}));

import ArticlePage, { generateMetadata } from './page';

const sampleResponse = {
  article: {
    id: 'art-1',
    legacyId: 'art1',
    slug: 'konstitutsiya-asoslari',
    category: 'konstitutsiya',
    relatedTopicId: 'konstitutsiya',
    title: 'Konstitutsiya asoslari',
    summary:
      'Oʻzbekiston Respublikasi Konstitutsiyasi davlat va jamiyat hayotining asosiy huquqiy poydevori hisoblanadi hamda fuqarolarning huquq va erkinliklarini kafolatlaydi.',
    authorName: 'Nodirbek Jalilov',
    publishedAt: '2026-02-15T10:00:00.000Z',
    updatedAt: '2026-02-16T10:00:00.000Z',
    readingMinutes: 5,
    contentLocale: 'uz' as const,
    html: '<h2 id="kirish">Kirish</h2><p>Matn</p>',
    toc: [{ id: 'kirish', text: 'Kirish', level: 2 as const }],
  },
  related: [],
};

describe('app/[locale]/maqolalar/[slug]/page', () => {
  beforeEach(() => {
    setRequestLocaleMock.mockReset();
    notFoundMock.mockClear();
    getArticleBySlugServerMock.mockReset();
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it('rejects invalid or unsafe slugs before calling server fetcher', async () => {
    for (const badSlug of ['.', '..', 'bad/slug', 'Bad_Slug', 'a'.repeat(121)]) {
      await expect(
        ArticlePage({ params: Promise.resolve({ locale: 'uz', slug: badSlug }) }),
      ).rejects.toThrow('NEXT_NOT_FOUND');

      expect(
        await generateMetadata({ params: Promise.resolve({ locale: 'uz', slug: badSlug }) }),
      ).toEqual({});
    }

    expect(notFoundMock).toHaveBeenCalledTimes(5);
    expect(getArticleBySlugServerMock).not.toHaveBeenCalled();
  });

  it('calls notFound when backend returns 404', async () => {
    getArticleBySlugServerMock.mockRejectedValue(
      new ApiError({ status: 404, code: 'NOT_FOUND', message: 'Not found' }),
    );

    await expect(
      ArticlePage({ params: Promise.resolve({ locale: 'uz', slug: 'missing-article' }) }),
    ).rejects.toThrow('NEXT_NOT_FOUND');

    expect(
      await generateMetadata({
        params: Promise.resolve({ locale: 'uz', slug: 'missing-article' }),
      }),
    ).toEqual({});
  });

  it('builds article SEO metadata with Highwire citation_* tags and truncated description', async () => {
    getArticleBySlugServerMock.mockResolvedValueOnce(sampleResponse);

    const metadata = await generateMetadata({
      params: Promise.resolve({ locale: 'ru', slug: 'konstitutsiya-asoslari' }),
    });

    expect(metadata.title).toBe('Konstitutsiya asoslari — MyHuquqPro');
    expect(metadata.description?.length).toBeLessThanOrEqual(155);
    expect(metadata.alternates).toEqual({
      canonical: 'https://myhuquqpro.uz/ru/maqolalar/konstitutsiya-asoslari',
      languages: {
        uz: 'https://myhuquqpro.uz/maqolalar/konstitutsiya-asoslari',
        ru: 'https://myhuquqpro.uz/ru/maqolalar/konstitutsiya-asoslari',
        en: 'https://myhuquqpro.uz/en/maqolalar/konstitutsiya-asoslari',
        'x-default': 'https://myhuquqpro.uz/maqolalar/konstitutsiya-asoslari',
      },
    });
    expect(metadata.openGraph).toMatchObject({
      type: 'article',
      locale: 'ru_RU',
      publishedTime: '2026-02-15T10:00:00.000Z',
      modifiedTime: '2026-02-16T10:00:00.000Z',
      authors: ['Nodirbek Jalilov'],
    });
    expect(metadata.other).toEqual({
      citation_title: 'Konstitutsiya asoslari',
      citation_author: 'Nodirbek Jalilov',
      citation_publication_date: '2026/02/15',
      citation_journal_title: 'MyHuquqPro.uz',
      citation_language: 'uz',
    });
  });

  it('renders JSON-LD script with escaped < and ArticleView', async () => {
    getArticleBySlugServerMock.mockResolvedValueOnce({
      ...sampleResponse,
      article: {
        ...sampleResponse.article,
        title: 'Test <script>',
      },
    });

    const el = await ArticlePage({
      params: Promise.resolve({ locale: 'uz', slug: 'konstitutsiya-asoslari' }),
    });

    const children = (
      el as { props: { children: [{ props: { type: string; children: string } }, unknown] } }
    ).props.children;
    const scriptEl = children[0];
    expect(scriptEl.props.type).toBe('application/ld+json');
    expect(scriptEl.props.children).toContain('ScholarlyArticle');
    expect(scriptEl.props.children).toContain('BreadcrumbList');
    expect(scriptEl.props.children).not.toContain('<');
  });
});
