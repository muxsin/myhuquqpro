import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { LeaderboardResponse } from '@/entities/attempt';
import { sessionKeys } from '@/entities/session';
import type { TopicSummary } from '@/entities/topic';
import type * as I18nModule from '@/shared/i18n';
import uzMessages from '@/shared/i18n/messages/uz.json';
import { HomeView } from './home-view';

vi.mock('@/shared/i18n', async () => {
  const actual = await vi.importActual<typeof I18nModule>('@/shared/i18n');
  return {
    ...actual,
    useRouter: () => ({ push: vi.fn() }),
  };
});

const sampleTopics: readonly TopicSummary[] = [
  {
    id: 'konstitutsiya',
    sort: 1,
    icon: 'landmark',
    name: { uz: 'Konstitutsiyaviy huquq' },
    description: { uz: 'Asosiy qonun' },
    practiceCount: 40,
  },
];

const emptyLeaderboard: LeaderboardResponse = {
  items: [],
  myPlace: null,
};

function renderHomeView(initialQuery?: string) {
  const client = new QueryClient({
    defaultOptions: { queries: { staleTime: Infinity, retry: false } },
  });
  client.setQueryData(sessionKeys.me(), null);

  return render(
    <NextIntlClientProvider locale="uz" messages={uzMessages}>
      <QueryClientProvider client={client}>
        <HomeView
          initialTopics={sampleTopics}
          initialLeaderboard={emptyLeaderboard}
          initialQuery={initialQuery}
        />
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
}

describe('HomeView', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('renders all home sections without weather, clock, or Ekspertlar block', () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => new Promise<Response>(() => undefined)),
    );

    renderHomeView('mehnat');

    expect(
      screen.getByRole('heading', { level: 1, name: uzMessages.home.title }),
    ).toBeInTheDocument();
    expect(screen.getByText('1 ta mavzu')).toBeInTheDocument();
    expect(screen.getByText('Konstitutsiyaviy huquq')).toBeInTheDocument();
    expect(screen.getByRole('searchbox', { name: uzMessages.search.inputLabel })).toHaveValue(
      'mehnat',
    );
    expect(screen.getByText(uzMessages.dtmCalculator.title)).toBeInTheDocument();
    expect(screen.getByText(uzMessages.practice.leaderboardEmpty)).toBeInTheDocument();
    expect(screen.getByText(uzMessages.sectionsHub.title)).toBeInTheDocument();
    expect(screen.getByText(uzMessages.homeFaq.title)).toBeInTheDocument();
    expect(screen.queryByText(/Ekspertlar/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Toshkent/i)).not.toBeInTheDocument();
  });

  it('shares selected timerMinutes between HomeTestEntry and TopicGrid practice button', async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn().mockImplementation((url: string, init?: RequestInit) => {
      if (init?.method === 'POST' && url.endsWith('/attempts')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              id: 'att-1',
              kind: 'practice',
              mode: 'practice',
              source: null,
              retryOf: null,
              topicId: 'konstitutsiya',
              timerMinutes: 15,
              status: 'active',
              serverNow: '2026-12-09T00:00:00.000Z',
              startedAt: '2026-12-09T00:00:00.000Z',
              deadlineAt: null,
              finishedAt: null,
              questionCount: 25,
              correctCount: 0,
              percent: null,
              grade: null,
              coinsAwarded: 0,
              xpAwarded: 0,
              items: [],
            }),
            { status: 201 },
          ),
        );
      }
      return Promise.resolve(
        new Response(JSON.stringify({ topics: sampleTopics }), { status: 200 }),
      );
    });
    vi.stubGlobal('fetch', fetchMock);

    renderHomeView();

    await user.click(screen.getByRole('combobox', { name: uzMessages.practice.timerLabel }));
    await user.click(screen.getByRole('option', { name: '15 daqiqa' }));

    await user.click(screen.getByRole('button', { name: uzMessages.topicGrid.practiceButton }));

    const postCall = fetchMock.mock.calls.find(
      ([url, init]) => init?.method === 'POST' && String(url).endsWith('/attempts'),
    );
    expect(postCall).toBeDefined();
    expect(JSON.parse(String(postCall?.[1]?.body))).toEqual({
      kind: 'practice',
      topicId: 'konstitutsiya',
      timerMinutes: 15,
    });
  });

  it('recovers QuickStats topic count on client fetch when initialTopics is undefined', async () => {
    const fetchMock = vi.fn().mockImplementation((url: string) => {
      if (String(url).endsWith('/leaderboard')) {
        return Promise.resolve(new Response(JSON.stringify(emptyLeaderboard), { status: 200 }));
      }
      return Promise.resolve(
        new Response(JSON.stringify({ topics: sampleTopics }), { status: 200 }),
      );
    });
    vi.stubGlobal('fetch', fetchMock);

    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    client.setQueryData(sessionKeys.me(), null);

    render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <QueryClientProvider client={client}>
          <HomeView initialTopics={undefined} initialLeaderboard={emptyLeaderboard} />
        </QueryClientProvider>
      </NextIntlClientProvider>,
    );

    await waitFor(() => expect(screen.getByText('1 ta mavzu')).toBeInTheDocument());
    expect(screen.getByText('Konstitutsiyaviy huquq')).toBeInTheDocument();
  });
});
