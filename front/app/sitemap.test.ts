import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type * as ArticleEntityModule from '@/entities/article';
import type * as SiteEntityModule from '@/entities/site';
import type * as TopicEntityModule from '@/entities/topic';
import { LANDING_SLUGS, SITEMAP_CACHE_TAG } from '@/shared/config';

const { connectionMock, getTopicsServerMock, getArticlesServerMock, getLandingPagesServerMock } =
  vi.hoisted(() => ({
    connectionMock: vi.fn(),
    getTopicsServerMock: vi.fn(),
    getArticlesServerMock: vi.fn(),
    getLandingPagesServerMock: vi.fn(),
  }));

vi.mock('next/server', () => ({ connection: connectionMock }));

vi.mock('@/entities/topic', async (importOriginal) => {
  const actual = await importOriginal<typeof TopicEntityModule>();
  return {
    ...actual,
    getTopicsServer: getTopicsServerMock,
  };
});

vi.mock('@/entities/article', async (importOriginal) => {
  const actual = await importOriginal<typeof ArticleEntityModule>();
  return {
    ...actual,
    getArticlesServer: getArticlesServerMock,
  };
});

vi.mock('@/entities/site', async (importOriginal) => {
  const actual = await importOriginal<typeof SiteEntityModule>();
  return {
    ...actual,
    getLandingPagesServer: getLandingPagesServerMock,
  };
});

import * as sitemapRoute from './sitemap';

const sitemap = sitemapRoute.default;

describe('app/sitemap', () => {
  beforeEach(() => {
    getTopicsServerMock.mockReset();
    getArticlesServerMock.mockReset();
    getLandingPagesServerMock.mockReset();
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it('is never prerendered: waits for a request before reading the API', async () => {
    connectionMock.mockRejectedValueOnce(new Error('prerender'));

    await expect(sitemap()).rejects.toThrow('prerender');

    expect(sitemapRoute).not.toHaveProperty('revalidate');
    expect(getTopicsServerMock).not.toHaveBeenCalled();
    expect(getArticlesServerMock).not.toHaveBeenCalled();
    expect(getLandingPagesServerMock).not.toHaveBeenCalled();
  });

  it('emits static, topic, paginated article, and landing URLs', async () => {
    getTopicsServerMock.mockResolvedValueOnce({
      topics: [
        {
          id: 'konstitutsiya',
          sort: 1,
          icon: 'landmark',
          name: { uz: 'Konstitutsiya' },
          description: { uz: 'Asosiy qonun' },
          practiceCount: 40,
        },
      ],
    });

    const page1Items = Array.from({ length: 50 }, (_, idx) => ({
      id: `art-${idx + 1}`,
      legacyId: null,
      slug: `article-${idx + 1}`,
      category: 'konstitutsiya',
      relatedTopicId: null,
      title: `Article ${idx + 1}`,
      summary: 'Summary text',
      authorName: 'Nodirbek Jalilov',
      publishedAt: '2026-12-01T10:00:00.000Z',
      updatedAt: '2026-12-02T10:00:00.000Z',
      readingMinutes: 4,
      contentLocale: 'uz' as const,
    }));
    const page2Items = [
      {
        ...page1Items[0],
        id: 'art-51',
        slug: 'article-51',
        updatedAt: '2026-12-03T12:00:00.000Z',
      },
    ];

    getArticlesServerMock
      .mockResolvedValueOnce({ items: page1Items, page: 1, size: 50, total: 51 })
      .mockResolvedValueOnce({ items: page2Items, page: 2, size: 50, total: 51 });

    getLandingPagesServerMock.mockResolvedValueOnce({
      items: [
        {
          slug: 'huquq-milliy-sertifikat',
          title: { uz: 'Title' },
          description: { uz: 'Desc' },
          keywords: { uz: 'kw' },
          pill: { uz: 'Pill' },
          h1: { uz: 'H1' },
          lead: { uz: 'Lead' },
          blocks: [{ heading: { uz: 'H' }, body: { uz: 'B' } }],
          updatedAt: '2026-12-09T09:00:00.000Z',
        },
      ],
    });

    const entries = await sitemap();
    const urls = entries.map((entry) => entry.url);

    expect(getTopicsServerMock).toHaveBeenCalledWith(
      expect.objectContaining({ tags: [SITEMAP_CACHE_TAG] }),
    );
    expect(getArticlesServerMock).toHaveBeenCalledTimes(2);
    expect(getArticlesServerMock).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({ page: 1, size: 50, tags: [SITEMAP_CACHE_TAG] }),
    );

    expect(urls).toContain('https://myhuquqpro.uz/');
    expect(urls).toContain('https://myhuquqpro.uz/ru');
    expect(urls).toContain('https://myhuquqpro.uz/en');
    expect(urls).toContain('https://myhuquqpro.uz/dev');
    expect(urls).toContain('https://myhuquqpro.uz/ru/dev');
    expect(urls).toContain('https://myhuquqpro.uz/en/dev');

    const devEntry = entries.find((entry) => entry.url === 'https://myhuquqpro.uz/dev');
    expect(devEntry?.alternates?.languages).toEqual({
      uz: 'https://myhuquqpro.uz/dev',
      ru: 'https://myhuquqpro.uz/ru/dev',
      en: 'https://myhuquqpro.uz/en/dev',
      'x-default': 'https://myhuquqpro.uz/dev',
    });
    expect(urls).toContain('https://myhuquqpro.uz/testlar/konstitutsiya');
    expect(urls).toContain('https://myhuquqpro.uz/ru/testlar/konstitutsiya');
    expect(urls).toContain('https://myhuquqpro.uz/maqolalar/article-1');
    expect(urls).toContain('https://myhuquqpro.uz/en/maqolalar/article-51');

    const article51Entry = entries.find(
      (entry) => entry.url === 'https://myhuquqpro.uz/maqolalar/article-51',
    );
    expect(article51Entry?.lastModified).toEqual(new Date('2026-12-03T12:00:00.000Z'));
    expect(article51Entry?.alternates?.languages).toEqual({
      uz: 'https://myhuquqpro.uz/maqolalar/article-51',
      ru: 'https://myhuquqpro.uz/ru/maqolalar/article-51',
      en: 'https://myhuquqpro.uz/en/maqolalar/article-51',
      'x-default': 'https://myhuquqpro.uz/maqolalar/article-51',
    });

    for (const slug of LANDING_SLUGS) {
      expect(urls).toContain(`https://myhuquqpro.uz/${slug}.html`);
      expect(urls).not.toContain(`https://myhuquqpro.uz/ru/${slug}.html`);
    }

    const landingEntry = entries.find(
      (entry) => entry.url === 'https://myhuquqpro.uz/huquq-milliy-sertifikat.html',
    );
    expect(landingEntry?.lastModified).toEqual(new Date('2026-12-09T09:00:00.000Z'));
    expect(landingEntry?.alternates?.languages).toEqual({
      uz: 'https://myhuquqpro.uz/huquq-milliy-sertifikat.html',
      'x-default': 'https://myhuquqpro.uz/huquq-milliy-sertifikat.html',
    });

    for (const forbidden of [
      '/admin',
      '/api',
      '/profil',
      '/test/',
      '/natija',
      '/duel',
      '/landing/',
      '/kirish',
      '/royxatdan-otish',
      '/parol-tiklash',
      '/sertifikat',
    ]) {
      expect(urls.some((url) => url.includes(forbidden))).toBe(false);
    }
  });

  it('falls back cleanly when API fetches fail so build/offline never crashes', async () => {
    getTopicsServerMock.mockRejectedValueOnce(new Error('offline'));
    getArticlesServerMock.mockRejectedValueOnce(new Error('offline'));
    getLandingPagesServerMock.mockRejectedValueOnce(new Error('offline'));

    const entries = await sitemap();
    const urls = entries.map((entry) => entry.url);

    expect(urls).toContain('https://myhuquqpro.uz/');
    for (const slug of LANDING_SLUGS) {
      expect(urls).toContain(`https://myhuquqpro.uz/${slug}.html`);
    }
  });
});
