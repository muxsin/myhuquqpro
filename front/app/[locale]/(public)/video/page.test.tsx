import type * as NextNavigationModule from 'next/navigation';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type * as TopicEntityModule from '@/entities/topic';
import type * as VideoEntityModule from '@/entities/video';
import uzMessages from '@/shared/i18n/messages/uz.json';

const { getVideosServerMock, getTopicsServerMock, setRequestLocaleMock, notFoundMock } = vi.hoisted(
  () => ({
    getVideosServerMock: vi.fn(),
    getTopicsServerMock: vi.fn(),
    setRequestLocaleMock: vi.fn(),
    notFoundMock: vi.fn(() => {
      throw new Error('NEXT_NOT_FOUND');
    }),
  }),
);

vi.mock('next-intl/server', () => ({
  setRequestLocale: setRequestLocaleMock,
  getTranslations: async ({ namespace }: { namespace: 'video' | 'nav' }) => {
    const bundle =
      namespace === 'video'
        ? (uzMessages.video as Record<string, unknown>)
        : (uzMessages.nav as Record<string, unknown>);
    return (key: string) => {
      const value = bundle[key];
      return typeof value === 'string' ? value : key;
    };
  },
}));

vi.mock('next/navigation', async () => {
  const actual = await vi.importActual<typeof NextNavigationModule>('next/navigation');
  return { ...actual, notFound: notFoundMock };
});

vi.mock('@/entities/video', async () => {
  const actual = await vi.importActual<typeof VideoEntityModule>('@/entities/video');
  return { ...actual, getVideosServer: getVideosServerMock };
});

vi.mock('@/entities/topic', async () => {
  const actual = await vi.importActual<typeof TopicEntityModule>('@/entities/topic');
  return { ...actual, getTopicsServer: getTopicsServerMock };
});

vi.mock('@/views/video', () => ({
  VideoView: ({
    initialVideos,
    initialTopics,
  }: {
    initialVideos?: { items: unknown[] };
    initialTopics?: { topics: unknown[] };
  }) => (
    <div
      data-testid="video-view"
      data-videos={String(initialVideos?.items.length ?? -1)}
      data-topics={String(initialTopics?.topics.length ?? -1)}
    />
  ),
}));

import VideoPage, { generateMetadata } from './page';

describe('app/[locale]/(public)/video/page', () => {
  beforeEach(() => {
    getVideosServerMock.mockReset();
    getTopicsServerMock.mockReset();
    setRequestLocaleMock.mockReset();
    notFoundMock.mockClear();
  });

  it('builds metadata, rejects invalid locale, and renders with fallback on fetch error', async () => {
    const meta = await generateMetadata({ params: Promise.resolve({ locale: 'uz' }) });
    expect(meta.title).toBe(uzMessages.video.metaTitle);
    expect(await generateMetadata({ params: Promise.resolve({ locale: 'de' }) })).toEqual({});

    await expect(VideoPage({ params: Promise.resolve({ locale: 'de' }) })).rejects.toThrow(
      'NEXT_NOT_FOUND',
    );

    getVideosServerMock.mockResolvedValue({ items: [{ id: '1' }] });
    getTopicsServerMock.mockResolvedValue({ topics: [{ id: 't1' }] });
    const html = renderToStaticMarkup(
      await VideoPage({ params: Promise.resolve({ locale: 'uz' }) }),
    );
    expect(html).toContain('data-videos="1"');
    expect(html).toContain('data-topics="1"');

    getVideosServerMock.mockRejectedValue(new Error('down'));
    getTopicsServerMock.mockRejectedValue(new Error('down'));
    const fallbackHtml = renderToStaticMarkup(
      await VideoPage({ params: Promise.resolve({ locale: 'ru' }) }),
    );
    expect(fallbackHtml).toContain('data-videos="-1"');
    expect(fallbackHtml).toContain('data-topics="-1"');
  });
});
