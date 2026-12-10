import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { attemptKeys, leaderboardKeys, type AttemptView } from '@/entities/attempt';
import { sessionKeys } from '@/entities/session';
import { topicKeys, type TopicSummary } from '@/entities/topic';
import { resetAuthRefreshState } from '@/shared/api';
import type * as I18nModule from '@/shared/i18n';
import uzMessages from '@/shared/i18n/messages/uz.json';
import { TopicsView } from './index';

vi.mock('@/shared/i18n', async () => {
  const actual = await vi.importActual<typeof I18nModule>('@/shared/i18n');
  return {
    ...actual,
    useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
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
  name: { uz: 'Konstitutsiyaviy huquq' },
  description: { uz: 'Asosiy qonun asoslari' },
  practiceCount: 45,
};

const activeAttempt: AttemptView = {
  id: '88888888-8888-4888-8888-888888888888',
  kind: 'practice',
  mode: 'practice',
  source: null,
  retryOf: null,
  topicId: 'constitution',
  timerMinutes: 30,
  status: 'active',
  serverNow: '2026-12-04T12:00:00.000Z',
  startedAt: '2026-12-04T12:00:00.000Z',
  deadlineAt: null,
  finishedAt: null,
  questionCount: 10,
  correctCount: 0,
  percent: null,
  grade: null,
  coinsAwarded: 0,
  xpAwarded: 0,
  items: [],
};

function renderTopicsView(client: QueryClient) {
  return render(
    <NextIntlClientProvider locale="uz" messages={uzMessages}>
      <QueryClientProvider client={client}>
        <TopicsView />
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
}

describe('views/topics', () => {
  beforeEach(() => {
    resetAuthRefreshState();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('renders demo card, active resume banner, topic cards, and leaderboard', () => {
    const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
    client.setQueryData(sessionKeys.me(), null);
    client.setQueryData(topicKeys.list(), { topics: [sampleTopic] });
    client.setQueryData(attemptKeys.active(), { attempt: activeAttempt });
    client.setQueryData(leaderboardKeys.top(), { items: [], myPlace: null });

    renderTopicsView(client);

    expect(
      screen.getByRole('heading', { level: 1, name: uzMessages.testsViews.topics.title }),
    ).toBeInTheDocument();
    expect(screen.getByText(uzMessages.testsViews.topics.resumeTitle)).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: uzMessages.testsViews.topics.resumeAction }),
    ).toHaveAttribute('href', `/test/${activeAttempt.id}`);
    expect(
      screen.getByRole('button', { name: uzMessages.practice.startDemoButton }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: uzMessages.testsViews.topics.examAction }),
    ).toHaveAttribute('href', '/imtihon');
    expect(screen.getByText('Konstitutsiyaviy huquq')).toBeInTheDocument();
    expect(screen.getByText('45 ta savol')).toBeInTheDocument();
    expect(screen.getByText(uzMessages.practice.leaderboardEmpty)).toBeInTheDocument();
  });

  it('renders empty state when topics list is empty', () => {
    const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
    client.setQueryData(sessionKeys.me(), null);
    client.setQueryData(topicKeys.list(), { topics: [] });
    client.setQueryData(attemptKeys.active(), { attempt: null });
    client.setQueryData(leaderboardKeys.top(), { items: [], myPlace: null });

    renderTopicsView(client);

    expect(screen.getByText(uzMessages.testsViews.topics.topicsEmpty)).toBeInTheDocument();
  });

  it('renders loading skeleton and error retry for topics', async () => {
    const user = userEvent.setup();
    let shouldFail = true;
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation((url: string) => {
        if (url.endsWith('/topics')) {
          if (shouldFail) {
            return Promise.resolve(new Response(null, { status: 500 }));
          }
          return Promise.resolve(
            new Response(JSON.stringify({ topics: [sampleTopic] }), { status: 200 }),
          );
        }
        if (url.endsWith('/attempts/active')) {
          return Promise.resolve(new Response(JSON.stringify({ attempt: null }), { status: 200 }));
        }
        return Promise.resolve(
          new Response(JSON.stringify({ items: [], myPlace: null }), { status: 200 }),
        );
      }),
    );

    const client = new QueryClient({
      defaultOptions: { queries: { retry: false, staleTime: 60_000 } },
    });
    client.setQueryData(sessionKeys.me(), null);

    renderTopicsView(client);

    expect(screen.getAllByRole('status', { name: uzMessages.common.loading })).toHaveLength(2);
    expect(
      await screen.findByText(uzMessages.testsViews.topics.topicsLoadError),
    ).toBeInTheDocument();

    shouldFail = false;
    await user.click(screen.getByRole('button', { name: uzMessages.common.retry }));
    await waitFor(() => expect(screen.getByText('Konstitutsiyaviy huquq')).toBeInTheDocument());
  });

  it('renders SSR initialTopics immediately without fetching /topics while still fetching activeAttempt', async () => {
    const fetchMock = vi.fn().mockImplementation((url: string) => {
      if (url.endsWith('/attempts/active')) {
        return Promise.resolve(new Response(JSON.stringify({ attempt: null }), { status: 200 }));
      }
      if (url.endsWith('/leaderboard')) {
        return Promise.resolve(
          new Response(JSON.stringify({ items: [], myPlace: null }), { status: 200 }),
        );
      }
      return Promise.reject(new Error(`Unexpected fetch: ${url}`));
    });
    vi.stubGlobal('fetch', fetchMock);

    const client = new QueryClient({
      defaultOptions: { queries: { retry: false, staleTime: 60_000 } },
    });
    client.setQueryData(sessionKeys.me(), null);

    render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <QueryClientProvider client={client}>
          <TopicsView initialTopics={[sampleTopic]} />
        </QueryClientProvider>
      </NextIntlClientProvider>,
    );

    expect(screen.getByText('Konstitutsiyaviy huquq')).toBeInTheDocument();
    expect(await screen.findByText(uzMessages.practice.leaderboardEmpty)).toBeInTheDocument();
    const calledUrls = fetchMock.mock.calls.map((call) => String(call[0]));
    expect(calledUrls.some((url) => url.endsWith('/topics'))).toBe(false);
    expect(calledUrls.some((url) => url.endsWith('/attempts/active'))).toBe(true);
    expect(calledUrls.some((url) => url.endsWith('/leaderboard'))).toBe(true);
  });
});
