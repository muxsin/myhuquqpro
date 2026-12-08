import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { duelKeys, type MyDuelsResponse } from '@/entities/duel';
import { resetAuthRefreshState } from '@/shared/api';
import { DUEL_PAGE_SIZE_DEFAULT } from '@/shared/config';
import type * as I18nModule from '@/shared/i18n';
import uzMessages from '@/shared/i18n/messages/uz.json';
import { MyDuelsList } from './index';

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

describe('widgets/my-duels', () => {
  beforeEach(() => {
    resetAuthRefreshState();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('renders empty state when user has no duels', () => {
    const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
    client.setQueryData<MyDuelsResponse>(duelKeys.mineList(1, DUEL_PAGE_SIZE_DEFAULT), {
      items: [],
      total: 0,
      page: 1,
      size: DUEL_PAGE_SIZE_DEFAULT,
    });

    render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <QueryClientProvider client={client}>
          <MyDuelsList />
        </QueryClientProvider>
      </NextIntlClientProvider>,
    );

    expect(screen.getByText(uzMessages.duel.myDuelsEmptyTitle)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: uzMessages.duel.createNewDuel })).toHaveAttribute(
      'href',
      '/duel',
    );
  });

  it('renders opponent names safely as text (no XSS) and supports paging', async () => {
    const user = userEvent.setup();
    const xssOpponent = '<script>alert(1)</script>';
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          items: [
            {
              slug: 'Page2Duel1',
              mode: 'link',
              status: 'finished',
              mySeat: 1,
              myAttemptId: '11111111-1111-4111-8111-111111111111',
              myCorrectCount: 19,
              myDurationMs: 240_000,
              opponentName: 'Kamola',
              opponentCorrectCount: 15,
              opponentDurationMs: 260_000,
              result: 'win',
              questionCount: 25,
              createdAt: '2026-12-08T10:00:00.000Z',
              expiresAt: '2026-12-15T10:00:00.000Z',
              finishedAt: '2026-12-08T11:00:00.000Z',
            },
          ],
          total: 12,
          page: 2,
          size: DUEL_PAGE_SIZE_DEFAULT,
        }),
        { status: 200 },
      ),
    );
    vi.stubGlobal('fetch', fetchMock);

    const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
    client.setQueryData<MyDuelsResponse>(duelKeys.mineList(1, DUEL_PAGE_SIZE_DEFAULT), {
      items: [
        {
          slug: 'Page1Duel1',
          mode: 'link',
          status: 'finished',
          mySeat: 1,
          myAttemptId: '11111111-1111-4111-8111-111111111111',
          myCorrectCount: 20,
          myDurationMs: 300_000,
          opponentName: xssOpponent,
          opponentCorrectCount: 18,
          opponentDurationMs: 310_000,
          result: 'win',
          questionCount: 25,
          createdAt: '2026-12-08T10:00:00.000Z',
          expiresAt: '2026-12-15T10:00:00.000Z',
          finishedAt: '2026-12-08T11:00:00.000Z',
        },
      ],
      total: 12,
      page: 1,
      size: DUEL_PAGE_SIZE_DEFAULT,
    });

    const { container } = render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <QueryClientProvider client={client}>
          <MyDuelsList />
        </QueryClientProvider>
      </NextIntlClientProvider>,
    );

    expect(screen.getByText(xssOpponent)).toBeInTheDocument();
    expect(container.querySelector('script')).toBeNull();
    expect(screen.getByText('1 / 2')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: uzMessages.duel.nextPage }));

    await waitFor(() => expect(screen.getByText('Kamola')).toBeInTheDocument());
    expect(screen.getByText('2 / 2')).toBeInTheDocument();
  });
});
