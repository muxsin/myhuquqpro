import type * as NextNavigationModule from 'next/navigation';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type * as AttemptEntityModule from '@/entities/attempt';
import type * as TopicEntityModule from '@/entities/topic';
import uzMessages from '@/shared/i18n/messages/uz.json';

const { getTopicsServerMock, getLeaderboardServerMock, setRequestLocaleMock, notFoundMock } =
  vi.hoisted(() => ({
    getTopicsServerMock: vi.fn(),
    getLeaderboardServerMock: vi.fn(),
    setRequestLocaleMock: vi.fn(),
    notFoundMock: vi.fn(() => {
      throw new Error('NEXT_NOT_FOUND');
    }),
  }));

vi.mock('next/navigation', async () => {
  const actual = await vi.importActual<typeof NextNavigationModule>('next/navigation');
  return { ...actual, notFound: notFoundMock };
});

vi.mock('next-intl/server', () => ({
  setRequestLocale: setRequestLocaleMock,
  getTranslations: async ({ namespace }: { namespace: 'home' }) => {
    const bundle = uzMessages[namespace] as Record<string, unknown>;
    return (key: string) => {
      const value = bundle[key];
      return typeof value === 'string' ? value : key;
    };
  },
}));

vi.mock('@/entities/topic', async () => {
  const actual = await vi.importActual<typeof TopicEntityModule>('@/entities/topic');
  return {
    ...actual,
    getTopicsServer: getTopicsServerMock,
  };
});

vi.mock('@/entities/attempt', async () => {
  const actual = await vi.importActual<typeof AttemptEntityModule>('@/entities/attempt');
  return {
    ...actual,
    getLeaderboardServer: getLeaderboardServerMock,
  };
});

vi.mock('@/views/home', () => ({
  HomeView: ({
    initialTopics,
    initialLeaderboard,
    initialQuery,
  }: {
    initialTopics?: unknown[];
    initialLeaderboard?: unknown;
    initialQuery?: string;
  }) => (
    <div
      data-testid="home-view"
      data-topics={String(initialTopics?.length ?? 0)}
      data-has-leaderboard={String(Boolean(initialLeaderboard))}
      data-query={initialQuery ?? ''}
    />
  ),
}));

import LocaleHomePage, { generateMetadata } from './page';

describe('app/[locale]/page', () => {
  beforeEach(() => {
    getTopicsServerMock.mockReset();
    getLeaderboardServerMock.mockReset();
    setRequestLocaleMock.mockReset();
  });

  it('builds localized home metadata with canonical and hreflang alternates', async () => {
    const metadata = await generateMetadata({ params: Promise.resolve({ locale: 'uz' }) });

    expect(metadata.title).toBe(uzMessages.home.metaTitle);
    expect(metadata.description).toBe(uzMessages.home.metaDescription);
    expect(metadata.alternates).toEqual({
      canonical: 'https://myhuquqpro.uz/',
      languages: {
        uz: 'https://myhuquqpro.uz/',
        ru: 'https://myhuquqpro.uz/ru',
        en: 'https://myhuquqpro.uz/en',
        'x-default': 'https://myhuquqpro.uz/',
      },
    });
  });

  it('fetches topics and leaderboard in parallel and passes q search param to HomeView', async () => {
    getTopicsServerMock.mockResolvedValue({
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
    getLeaderboardServerMock.mockResolvedValue({ items: [], myPlace: null });

    const element = await LocaleHomePage({
      params: Promise.resolve({ locale: 'uz' }),
      searchParams: Promise.resolve({ q: 'mehnat' }),
    });
    const html = renderToStaticMarkup(element);

    expect(setRequestLocaleMock).toHaveBeenCalledWith('uz');
    expect(getTopicsServerMock).toHaveBeenCalledWith({ locale: 'uz' });
    expect(getLeaderboardServerMock).toHaveBeenCalledWith({ locale: 'uz' });
    expect(html).toContain('data-testid="home-view"');
    expect(html).toContain('data-topics="1"');
    expect(html).toContain('data-has-leaderboard="true"');
    expect(html).toContain('data-query="mehnat"');
    expect(html).toContain('WebSite');
    expect(html).toContain('EducationalOrganization');
  });

  it('falls back to undefined when server fetches reject', async () => {
    getTopicsServerMock.mockRejectedValue(new Error('network'));
    getLeaderboardServerMock.mockRejectedValue(new Error('network'));

    const element = await LocaleHomePage({
      params: Promise.resolve({ locale: 'ru' }),
      searchParams: Promise.resolve({}),
    });
    const html = renderToStaticMarkup(element);

    expect(html).toContain('data-topics="0"');
    expect(html).toContain('data-has-leaderboard="false"');
    expect(html).toContain('data-query=""');

    const arrayHtml = renderToStaticMarkup(
      await LocaleHomePage({
        params: Promise.resolve({ locale: 'en' }),
        searchParams: Promise.resolve({ q: ['mehnat', 'other'] }),
      }),
    );
    expect(arrayHtml).toContain('data-query="mehnat"');

    expect(await generateMetadata({ params: Promise.resolve({ locale: 'de' }) })).toEqual({});
    await expect(
      LocaleHomePage({
        params: Promise.resolve({ locale: 'de' }),
        searchParams: Promise.resolve({}),
      }),
    ).rejects.toThrow('NEXT_NOT_FOUND');
  });
});
