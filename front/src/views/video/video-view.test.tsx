import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { TopicsResponse } from '@/entities/topic';
import type { VideosResponse } from '@/entities/video';
import type * as I18nModule from '@/shared/i18n';
import uzMessages from '@/shared/i18n/messages/uz.json';
import { VideoView } from './index';

vi.mock('@/shared/i18n', async () => {
  const actual = await vi.importActual<typeof I18nModule>('@/shared/i18n');
  return {
    ...actual,
    Link: ({ href, children, ...props }: { href: string; children: ReactNode }) => (
      <a href={href} {...props}>
        {children}
      </a>
    ),
  };
});

const sampleVideos: VideosResponse = {
  items: [
    {
      id: 'vid-1',
      title: { uz: 'Konstitutsiya darsi' },
      topicId: 'konstitutsiya',
      topicName: { uz: 'Konstitutsiya' },
      youtubeId: 'abc123def45',
      position: 0,
      createdAt: '2026-12-08T10:00:00.000Z',
    },
  ],
};

const sampleTopics: TopicsResponse = {
  topics: [
    {
      id: 'konstitutsiya',
      sort: 1,
      icon: 'scale',
      name: { uz: 'Konstitutsiya' },
      description: { uz: 'Asosiy qonun' },
      practiceCount: 10,
    },
  ],
};

describe('views/video', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('renders video grid from initial SSR data without redundant client fetches', () => {
    const fetchMock = vi.fn(() =>
      Promise.resolve(new Response(JSON.stringify(sampleTopics), { status: 200 })),
    );
    vi.stubGlobal('fetch', fetchMock);

    const client = new QueryClient({
      defaultOptions: { queries: { staleTime: 60_000 } },
    });
    render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <QueryClientProvider client={client}>
          <VideoView initialVideos={sampleVideos} initialTopics={sampleTopics} />
        </QueryClientProvider>
      </NextIntlClientProvider>,
    );

    expect(screen.getByRole('heading', { level: 1, name: uzMessages.video.title })).toBeVisible();
    expect(screen.getByText('Konstitutsiya darsi')).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('renders loading skeleton and error state with retry when fetch fails', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve(new Response(null, { status: 500 }))),
    );

    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <QueryClientProvider client={client}>
          <VideoView />
        </QueryClientProvider>
      </NextIntlClientProvider>,
    );

    expect(screen.getByRole('status', { name: uzMessages.common.loading })).toBeInTheDocument();
    await waitFor(() => expect(screen.getByText(uzMessages.video.loadError)).toBeInTheDocument());
  });
});
