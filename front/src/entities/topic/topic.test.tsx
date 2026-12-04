import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, renderHook, screen, waitFor } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetAuthRefreshState } from '@/shared/api';
import type * as I18nModule from '@/shared/i18n';
import ruMessages from '@/shared/i18n/messages/ru.json';
import uzMessages from '@/shared/i18n/messages/uz.json';
import {
  getTopics,
  getTopicsServer,
  TopicCard,
  topicKeys,
  TopicsResponseSchema,
  useTopics,
  type TopicSummary,
} from './index';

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

const sampleTopic: TopicSummary = {
  id: 'constitution',
  sort: 1,
  icon: 'scroll-text',
  name: { uz: 'Konstitutsiyaviy huquq', ru: 'Конституционное право' },
  description: { uz: 'Asosiy qonun asoslari', ru: 'Основы основного закона' },
  practiceCount: 45,
};

describe('entities/topic', () => {
  beforeEach(() => {
    resetAuthRefreshState();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    delete process.env['API_INTERNAL_URL'];
  });

  it('validates TopicsResponseSchema and rejects malformed payloads', () => {
    expect(TopicsResponseSchema.parse({ topics: [sampleTopic] })).toEqual({
      topics: [sampleTopic],
    });
    expect(() =>
      TopicsResponseSchema.parse({ topics: [{ ...sampleTopic, practiceCount: -1 }] }),
    ).toThrow();
  });

  it('fetches topics on client and server with expected cache tags', async () => {
    process.env['API_INTERNAL_URL'] = 'http://127.0.0.1:4000/api';
    const fetchMock = vi
      .fn()
      .mockImplementation(() =>
        Promise.resolve(new Response(JSON.stringify({ topics: [sampleTopic] }), { status: 200 })),
      );
    vi.stubGlobal('fetch', fetchMock);

    await expect(getTopics()).resolves.toEqual({ topics: [sampleTopic] });
    await expect(getTopicsServer({ locale: 'ru' })).resolves.toEqual({ topics: [sampleTopic] });

    const [, serverInit] = fetchMock.mock.calls[1] as [string, RequestInit & { next?: unknown }];
    expect(serverInit.next).toEqual({ revalidate: 300, tags: ['topics'] });
  });

  it('useTopics returns parsed topic list from TanStack Query', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockImplementation(() =>
          Promise.resolve(new Response(JSON.stringify({ topics: [sampleTopic] }), { status: 200 })),
        ),
    );

    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );

    const { result } = renderHook(() => useTopics(), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.topics).toEqual([sampleTopic]);
    expect(client.getQueryData(topicKeys.list())).toEqual({ topics: [sampleTopic] });
  });

  it('TopicCard renders localized copy, question count, progress bar, and link', () => {
    const { rerender } = render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <TopicCard
          topic={sampleTopic}
          questionCountLabel="45 ta savol"
          progressPercent={60}
          progressLabel="Oʻzlashtirish"
          href="/testlar/constitution"
        />
      </NextIntlClientProvider>,
    );

    expect(screen.getByText('Konstitutsiyaviy huquq')).toBeInTheDocument();
    expect(screen.getByText('Asosiy qonun asoslari')).toBeInTheDocument();
    expect(screen.getByText('45 ta savol')).toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: 'Oʻzlashtirish' })).toHaveAttribute(
      'aria-valuenow',
      '60',
    );
    expect(screen.getByRole('link')).toHaveAttribute('href', '/testlar/constitution');

    rerender(
      <NextIntlClientProvider locale="ru" messages={ruMessages}>
        <TopicCard
          topic={sampleTopic}
          questionCountLabel="45 вопросов"
          actionSlot={<button type="button">Начать</button>}
        />
      </NextIntlClientProvider>,
    );

    expect(screen.getByText('Конституционное право')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Начать' })).toBeInTheDocument();
  });
});
