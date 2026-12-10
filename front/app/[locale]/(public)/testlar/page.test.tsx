import type * as NextNavigationModule from 'next/navigation';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type * as AttemptEntityModule from '@/entities/attempt';
import type * as TopicEntityModule from '@/entities/topic';
import uzMessages from '@/shared/i18n/messages/uz.json';

const {
  getTopicsServerMock,
  getLeaderboardServerMock,
  setRequestLocaleMock,
  cookiesMock,
  notFoundMock,
} = vi.hoisted(() => ({
  getTopicsServerMock: vi.fn(),
  getLeaderboardServerMock: vi.fn(),
  setRequestLocaleMock: vi.fn(),
  cookiesMock: vi.fn(async (): Promise<{ has: (name: string) => boolean }> => ({
    has: () => false,
  })),
  notFoundMock: vi.fn(() => {
    throw new Error('NEXT_NOT_FOUND');
  }),
}));

vi.mock('next-intl/server', () => ({
  setRequestLocale: setRequestLocaleMock,
  getTranslations: async ({ namespace }: { namespace: 'testsViews.topics' | 'nav' }) => {
    const bundle =
      namespace === 'testsViews.topics'
        ? (uzMessages.testsViews.topics as Record<string, unknown>)
        : (uzMessages.nav as Record<string, unknown>);
    return (key: string) => {
      const value = bundle[key];
      return typeof value === 'string' ? value : key;
    };
  },
}));

vi.mock('next/headers', () => ({
  cookies: cookiesMock,
}));

vi.mock('next/navigation', async () => {
  const actual = await vi.importActual<typeof NextNavigationModule>('next/navigation');
  return {
    ...actual,
    notFound: notFoundMock,
  };
});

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

vi.mock('@/views/topics', () => ({
  TopicsView: ({
    initialTopics,
    initialLeaderboard,
    hasAttemptCookie,
  }: {
    initialTopics?: unknown[];
    initialLeaderboard?: unknown;
    hasAttemptCookie?: boolean;
  }) => (
    <div
      data-testid="topics-view"
      data-topics={String(initialTopics?.length ?? 0)}
      data-has-leaderboard={String(Boolean(initialLeaderboard))}
      data-has-attempt-cookie={String(Boolean(hasAttemptCookie))}
    />
  ),
}));

import TopicsPage, { generateMetadata } from './page';

describe('app/[locale]/(public)/testlar/page', () => {
  beforeEach(() => {
    getTopicsServerMock.mockReset();
    getLeaderboardServerMock.mockReset();
    setRequestLocaleMock.mockReset();
    notFoundMock.mockClear();
    cookiesMock.mockResolvedValue({
      has: () => false,
    });
  });

  it('builds localized topics metadata and returns empty object for unsupported locales', async () => {
    const metadata = await generateMetadata({ params: Promise.resolve({ locale: 'uz' }) });

    expect(metadata.title).toBe(uzMessages.testsViews.topics.metaTitle);
    expect(metadata.description).toBe(uzMessages.testsViews.topics.metaDescription);
    expect(metadata.alternates).toEqual({
      canonical: 'https://myhuquqpro.uz/testlar',
      languages: {
        uz: 'https://myhuquqpro.uz/testlar',
        ru: 'https://myhuquqpro.uz/ru/testlar',
        en: 'https://myhuquqpro.uz/en/testlar',
        'x-default': 'https://myhuquqpro.uz/testlar',
      },
    });

    const invalid = await generateMetadata({ params: Promise.resolve({ locale: 'de' }) });
    expect(invalid).toEqual({});
  });

  it('calls notFound for invalid locales', async () => {
    await expect(TopicsPage({ params: Promise.resolve({ locale: 'de' }) })).rejects.toThrow(
      'NEXT_NOT_FOUND',
    );
    expect(notFoundMock).toHaveBeenCalledTimes(1);
  });

  it('fetches topics and leaderboard in parallel and passes initialTopics, initialLeaderboard, and hasAttemptCookie', async () => {
    cookiesMock.mockResolvedValue({
      has: (name: string) => name === 'mhp_guest',
    });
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

    const element = await TopicsPage({ params: Promise.resolve({ locale: 'uz' }) });
    const html = renderToStaticMarkup(element);

    expect(setRequestLocaleMock).toHaveBeenCalledWith('uz');
    expect(getTopicsServerMock).toHaveBeenCalledWith({ locale: 'uz' });
    expect(getLeaderboardServerMock).toHaveBeenCalledWith({ locale: 'uz' });
    expect(html).toContain('data-testid="topics-view"');
    expect(html).toContain('data-topics="1"');
    expect(html).toContain('data-has-leaderboard="true"');
    expect(html).toContain('data-has-attempt-cookie="true"');
    expect(html).toContain('BreadcrumbList');
  });

  it('falls back to undefined props and false hasAttemptCookie when fetches reject and cookies are absent', async () => {
    getTopicsServerMock.mockRejectedValue(new Error('network'));
    getLeaderboardServerMock.mockRejectedValue(new Error('network'));

    const element = await TopicsPage({ params: Promise.resolve({ locale: 'ru' }) });
    const html = renderToStaticMarkup(element);

    expect(html).toContain('data-topics="0"');
    expect(html).toContain('data-has-leaderboard="false"');
    expect(html).toContain('data-has-attempt-cookie="false"');
  });
});
