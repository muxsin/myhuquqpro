import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  getVideos,
  getVideosServer,
  useVideos,
  videoKeys,
  VideosResponseSchema,
  youtubeEmbedUrl,
  youtubeThumbUrl,
  type VideosResponse,
} from './index';

const sampleVideos: VideosResponse = {
  items: [
    {
      id: 'vid-1',
      title: { uz: 'Konstitutsiya asoslari', ru: 'Основы Конституции', en: 'Constitution basics' },
      topicId: 'konstitutsiya',
      topicName: { uz: 'Konstitutsiya' },
      youtubeId: 'dQw4w9WgXcQ',
      position: 0,
      createdAt: '2026-12-08T10:00:00.000Z',
    },
  ],
};

describe('entities/video', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('builds YouTube thumbnail and nocookie embed URLs', () => {
    expect(youtubeThumbUrl('dQw4w9WgXcQ')).toBe('https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg');
    expect(youtubeEmbedUrl('dQw4w9WgXcQ')).toBe(
      'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?autoplay=1&rel=0',
    );
  });

  it('validates VideosResponseSchema, rejects malformed youtubeId, and builds query keys', () => {
    expect(VideosResponseSchema.parse(sampleVideos)).toEqual(sampleVideos);
    expect(() =>
      VideosResponseSchema.parse({
        items: [{ ...sampleVideos.items[0]!, youtubeId: '../bad' }],
      }),
    ).toThrow();
    expect(videoKeys.list()).toEqual(['videos', 'list', 'all']);
    expect(videoKeys.list('konstitutsiya')).toEqual(['videos', 'list', 'konstitutsiya']);
  });

  it('fetches videos on client and server and exposes items from useVideos', async () => {
    const fetchMock = vi
      .fn()
      .mockImplementation(() =>
        Promise.resolve(new Response(JSON.stringify(sampleVideos), { status: 200 })),
      );
    vi.stubGlobal('fetch', fetchMock);

    const clientResult = await getVideos({ topic: 'konstitutsiya' });
    expect(clientResult).toEqual(sampleVideos);
    expect(fetchMock.mock.calls[0]?.[0]).toBe('/api/videos?topic=konstitutsiya');

    const serverResult = await getVideosServer({ locale: 'uz' });
    expect(serverResult).toEqual(sampleVideos);
    expect(fetchMock.mock.calls[1]?.[1]).toMatchObject({
      next: { revalidate: 3_600, tags: ['videos'] },
    });

    const client = new QueryClient();
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );

    const { result } = renderHook(() => useVideos({ initialData: sampleVideos }), { wrapper });
    await waitFor(() => expect(result.current.items).toEqual(sampleVideos.items));
  });
});
