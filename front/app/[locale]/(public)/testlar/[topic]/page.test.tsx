import type * as NextNavigationModule from 'next/navigation';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type * as TopicEntityModule from '@/entities/topic';
import uzMessages from '@/shared/i18n/messages/uz.json';

const { getTopicsServerMock, setRequestLocaleMock, notFoundMock } = vi.hoisted(() => ({
  getTopicsServerMock: vi.fn(),
  setRequestLocaleMock: vi.fn(),
  notFoundMock: vi.fn(() => {
    throw new Error('NEXT_NOT_FOUND');
  }),
}));

vi.mock('next-intl/server', () => ({
  setRequestLocale: setRequestLocaleMock,
  getTranslations: async ({ namespace }: { namespace: 'testsViews.topicDetail' | 'nav' }) => {
    const bundle =
      namespace === 'testsViews.topicDetail'
        ? (uzMessages.testsViews.topicDetail as Record<string, unknown>)
        : (uzMessages.nav as Record<string, unknown>);
    return (key: string, values?: Record<string, string>) => {
      const value = bundle[key];
      if (typeof value !== 'string') return key;
      return values ? value.replace('{topic}', values['topic'] ?? '') : value;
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

vi.mock('@/entities/topic', async () => {
  const actual = await vi.importActual<typeof TopicEntityModule>('@/entities/topic');
  return {
    ...actual,
    getTopicsServer: getTopicsServerMock,
  };
});

vi.mock('@/views/topic', () => ({
  TopicDetailView: ({ topicId, initialTopics }: { topicId: string; initialTopics?: unknown[] }) => (
    <div
      data-testid="topic-detail-view"
      data-topic-id={topicId}
      data-topics={String(initialTopics?.length ?? 0)}
    />
  ),
}));

import TopicDetailPage, { generateMetadata } from './page';

describe('app/[locale]/(public)/testlar/[topic]/page', () => {
  beforeEach(() => {
    getTopicsServerMock.mockReset();
    setRequestLocaleMock.mockReset();
    notFoundMock.mockClear();
  });

  it('builds matched and fallback metadata and rejects invalid locale', async () => {
    getTopicsServerMock.mockResolvedValue({
      topics: [
        {
          id: 'mehnat',
          sort: 1,
          icon: 'briefcase',
          name: { uz: 'Mehnat huquqi' },
          description: { uz: 'Tavsif' },
          practiceCount: 20,
        },
      ],
    });

    const matched = await generateMetadata({
      params: Promise.resolve({ locale: 'uz', topic: 'mehnat' }),
    });
    expect(matched.title).toContain('Mehnat huquqi');

    const unmatched = await generateMetadata({
      params: Promise.resolve({ locale: 'uz', topic: 'other' }),
    });
    expect(unmatched.title).toBe(uzMessages.testsViews.topicDetail.metaTitle);

    expect(
      await generateMetadata({
        params: Promise.resolve({ locale: 'de', topic: 'mehnat' }),
      }),
    ).toEqual({});

    await expect(
      TopicDetailPage({
        params: Promise.resolve({ locale: 'de', topic: 'mehnat' }),
      }),
    ).rejects.toThrow('NEXT_NOT_FOUND');
  });

  it('decodes topicId, renders breadcrumb and TopicDetailView, and handles decode/fetch errors', async () => {
    getTopicsServerMock.mockResolvedValue({
      topics: [
        {
          id: 'mehnat',
          sort: 1,
          icon: 'briefcase',
          name: { uz: 'Mehnat huquqi' },
          description: { uz: 'Tavsif' },
          practiceCount: 20,
        },
      ],
    });

    const html = renderToStaticMarkup(
      await TopicDetailPage({
        params: Promise.resolve({ locale: 'uz', topic: 'mehnat' }),
      }),
    );
    expect(setRequestLocaleMock).toHaveBeenCalledWith('uz');
    expect(html).toContain('data-topic-id="mehnat"');
    expect(html).toContain('data-topics="1"');
    expect(html).toContain('Mehnat huquqi');

    getTopicsServerMock.mockRejectedValue(new Error('network'));
    const fallbackHtml = renderToStaticMarkup(
      await TopicDetailPage({
        params: Promise.resolve({ locale: 'ru', topic: '%E0%A4%A' }),
      }),
    );
    expect(fallbackHtml).toContain('data-topic-id="%E0%A4%A"');
    expect(fallbackHtml).toContain('data-topics="0"');
  });
});
