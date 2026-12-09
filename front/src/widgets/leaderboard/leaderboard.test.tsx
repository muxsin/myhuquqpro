import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { leaderboardKeys, type LeaderboardResponse } from '@/entities/attempt';
import { sessionKeys, type SessionUser } from '@/entities/session';
import { resetAuthRefreshState } from '@/shared/api';
import uzMessages from '@/shared/i18n/messages/uz.json';
import { LeaderboardList } from './index';

const currentUser: SessionUser = {
  id: 'u-12',
  email: 'ali@example.uz',
  name: 'Ali Valiyev',
  role: 'user',
  isOwner: false,
  locale: 'uz',
  proUntil: null,
  coins: 120,
  xp: 250,
  rank: {
    key: 'stajyor',
    label: 'Stajyor',
    icon: 'notebook-pen',
    minXp: 200,
    nextMinXp: 500,
    nextLabel: 'Huquqshunos',
  },
  attemptsCount: 4,
  bestPercent: 85,
  bestGrade: 'A',
};

const sampleBoard: LeaderboardResponse = {
  items: [
    {
      position: 1,
      userId: 'u-1',
      name: 'Nodirbek Jalilov',
      xp: 2450,
      rank: {
        key: 'tergovchi',
        label: 'Tergovchi',
        icon: 'search',
        minXp: 2300,
        nextMinXp: 3000,
        nextLabel: 'Prokuror',
      },
      attemptsCount: 20,
      bestPercent: 95,
    },
  ],
  myPlace: {
    position: 12,
    userId: 'u-12',
    name: 'Ali Valiyev',
    xp: 250,
    rank: currentUser.rank,
    attemptsCount: 4,
    bestPercent: 85,
  },
};

describe('widgets/leaderboard', () => {
  beforeEach(() => {
    resetAuthRefreshState();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('renders top list, rank badge, and separate myPlace row', () => {
    const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
    client.setQueryData(sessionKeys.me(), currentUser);
    client.setQueryData(leaderboardKeys.top(), sampleBoard);

    render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <QueryClientProvider client={client}>
          <LeaderboardList />
        </QueryClientProvider>
      </NextIntlClientProvider>,
    );

    expect(screen.getByText('Nodirbek Jalilov')).toBeInTheDocument();
    expect(screen.getByText('2 450 XP')).toBeInTheDocument();
    expect(screen.getByText(uzMessages.practice.leaderboardMyPlace)).toBeInTheDocument();
    expect(screen.getByText('Ali Valiyev')).toBeInTheDocument();
    expect(screen.getByText('AV')).toBeInTheDocument();
  });

  it('renders empty state with zero fake rows when leaderboard is empty', () => {
    const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
    client.setQueryData(sessionKeys.me(), null);
    client.setQueryData(leaderboardKeys.top(), { items: [], myPlace: null });

    render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <QueryClientProvider client={client}>
          <LeaderboardList />
        </QueryClientProvider>
      </NextIntlClientProvider>,
    );

    expect(screen.getByText(uzMessages.practice.leaderboardEmpty)).toBeInTheDocument();
    expect(screen.queryByText('Nodirbek Jalilov')).not.toBeInTheDocument();
  });

  it('renders loading skeleton and error retry state', async () => {
    const user = userEvent.setup();
    let shouldFail = true;
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation(() => {
        if (shouldFail) {
          return Promise.resolve(new Response(null, { status: 500 }));
        }
        return Promise.resolve(new Response(JSON.stringify(sampleBoard), { status: 200 }));
      }),
    );

    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    client.setQueryData(sessionKeys.me(), null);

    render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <QueryClientProvider client={client}>
          <LeaderboardList />
        </QueryClientProvider>
      </NextIntlClientProvider>,
    );

    expect(screen.getByRole('status', { name: uzMessages.common.loading })).toBeInTheDocument();
    expect(await screen.findByText(uzMessages.practice.errors.actionFailed)).toBeInTheDocument();

    shouldFail = false;
    await user.click(screen.getByRole('button', { name: uzMessages.common.retry }));
    await waitFor(() => expect(screen.getByText('Nodirbek Jalilov')).toBeInTheDocument());
  });

  it('renders server initialData immediately and shows EmptyState when initialData is empty', () => {
    const fetchMock = vi.fn(() => new Promise<Response>(() => undefined));
    vi.stubGlobal('fetch', fetchMock);

    const client = new QueryClient({
      defaultOptions: { queries: { staleTime: Infinity, retry: false } },
    });
    client.setQueryData(sessionKeys.me(), null);

    const { unmount } = render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <QueryClientProvider client={client}>
          <LeaderboardList initialData={sampleBoard} />
        </QueryClientProvider>
      </NextIntlClientProvider>,
    );

    expect(screen.getByText('Nodirbek Jalilov')).toBeInTheDocument();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    unmount();

    const emptyClient = new QueryClient({
      defaultOptions: { queries: { staleTime: Infinity, retry: false } },
    });
    emptyClient.setQueryData(sessionKeys.me(), null);

    render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <QueryClientProvider client={emptyClient}>
          <LeaderboardList initialData={{ items: [], myPlace: null }} />
        </QueryClientProvider>
      </NextIntlClientProvider>,
    );

    expect(screen.getByText(uzMessages.practice.leaderboardEmpty)).toBeInTheDocument();
    expect(screen.queryByText('Nodirbek Jalilov')).not.toBeInTheDocument();
  });
});
