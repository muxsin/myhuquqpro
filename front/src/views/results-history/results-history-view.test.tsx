import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ResultsResponse } from '@/entities/attempt';
import { sessionKeys, type SessionUser } from '@/entities/session';
import { resetAuthRefreshState } from '@/shared/api';
import type * as I18nModule from '@/shared/i18n';
import uzMessages from '@/shared/i18n/messages/uz.json';
import { ResultsHistoryView } from './index';

const { replaceMock } = vi.hoisted(() => ({
  replaceMock: vi.fn(),
}));

vi.mock('@/shared/i18n', async () => {
  const actual = await vi.importActual<typeof I18nModule>('@/shared/i18n');
  return {
    ...actual,
    useRouter: () => ({ replace: replaceMock, push: vi.fn() }),
    Link: ({ href, children, ...props }: { href: string; children: ReactNode }) => (
      <a href={href} {...props}>
        {children}
      </a>
    ),
  };
});

const signedInUser: SessionUser = {
  id: 'u-1',
  email: 'ali@example.uz',
  name: 'Ali Valiyev',
  role: 'user',
  isOwner: false,
  locale: 'uz',
  proUntil: null,
  coins: 0,
  xp: 0,
  rank: {
    key: 'talaba',
    label: 'Talaba',
    icon: 'graduation-cap',
    minXp: 0,
    nextMinXp: 200,
    nextLabel: 'Stajyor',
  },
  attemptsCount: 0,
  bestPercent: null,
  bestGrade: null,
};

const page1: ResultsResponse = {
  items: [
    {
      id: 'res-1',
      kind: 'practice',
      topicId: 'constitution',
      topicName: { uz: 'Konstitutsiya' },
      questionCount: 25,
      correctCount: 22,
      percent: 88,
      grade: 'A',
      coinsAwarded: 40,
      xpAwarded: 40,
      startedAt: '2026-12-04T10:00:00.000Z',
      finishedAt: '2026-12-04T10:20:00.000Z',
    },
  ],
  nextCursor: 'cursor-2',
};

const page2: ResultsResponse = {
  items: [
    {
      id: 'res-2',
      kind: 'demo',
      topicId: null,
      topicName: null,
      questionCount: 25,
      correctCount: 15,
      percent: 60,
      grade: 'B',
      coinsAwarded: 0,
      xpAwarded: 0,
      startedAt: '2026-12-03T10:00:00.000Z',
      finishedAt: '2026-12-03T10:20:00.000Z',
    },
  ],
  nextCursor: null,
};

describe('views/results-history', () => {
  beforeEach(() => {
    resetAuthRefreshState();
    replaceMock.mockReset();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('redirects guests via RequireAuth', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
    client.setQueryData(sessionKeys.me(), null);

    render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <QueryClientProvider client={client}>
          <ResultsHistoryView />
        </QueryClientProvider>
      </NextIntlClientProvider>,
    );

    await waitFor(() => expect(replaceMock).toHaveBeenCalledWith('/kirish'));
  });

  it('renders cursor-paginated attempts with links to /natija/[id] and load more', async () => {
    const user = userEvent.setup();
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation((url: string) => {
        if (url.includes('cursor=cursor-2')) {
          return Promise.resolve(new Response(JSON.stringify(page2), { status: 200 }));
        }
        return Promise.resolve(new Response(JSON.stringify(page1), { status: 200 }));
      }),
    );

    const client = new QueryClient({
      defaultOptions: { queries: { staleTime: Infinity, retry: false } },
    });
    client.setQueryData(sessionKeys.me(), signedInUser);

    render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <QueryClientProvider client={client}>
          <ResultsHistoryView />
        </QueryClientProvider>
      </NextIntlClientProvider>,
    );

    expect(await screen.findByText('Konstitutsiya')).toBeInTheDocument();
    expect(screen.getByText('22 / 25 (88%)')).toBeInTheDocument();
    expect(screen.getByText('04.12.2026')).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: uzMessages.testsViews.resultsHistory.viewResult }),
    ).toHaveAttribute('href', '/natija/res-1');

    await user.click(
      screen.getByRole('button', { name: uzMessages.testsViews.resultsHistory.loadMore }),
    );

    expect(await screen.findByText(uzMessages.practice.kindLabels.demo)).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: uzMessages.testsViews.resultsHistory.loadMore }),
    ).not.toBeInTheDocument();
  });

  it('renders empty state with CTA to /testlar when there are no results', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockImplementation(() =>
          Promise.resolve(
            new Response(JSON.stringify({ items: [], nextCursor: null }), { status: 200 }),
          ),
        ),
    );

    const client = new QueryClient({
      defaultOptions: { queries: { staleTime: Infinity, retry: false } },
    });
    client.setQueryData(sessionKeys.me(), signedInUser);

    render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <QueryClientProvider client={client}>
          <ResultsHistoryView />
        </QueryClientProvider>
      </NextIntlClientProvider>,
    );

    expect(
      await screen.findByText(uzMessages.testsViews.resultsHistory.emptyTitle),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: uzMessages.testsViews.resultsHistory.startTests }),
    ).toHaveAttribute('href', '/testlar');
  });
});
