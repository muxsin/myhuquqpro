import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  duelKeys,
  LIVE_CLIENT_EVENTS,
  LIVE_SERVER_EVENTS,
  type DuelViewResponse,
} from '@/entities/duel';
import type * as SessionModule from '@/entities/session';
import type * as SharedApiModule from '@/shared/api';
import type * as I18nModule from '@/shared/i18n';
import uzMessages from '@/shared/i18n/messages/uz.json';
import { DuelRoomView } from './index';

const { listeners, socket } = vi.hoisted(() => {
  const listeners = new Map<string, (payload?: unknown) => void>();
  const socket = {
    connected: false,
    on: vi.fn((event: string, listener: (payload?: unknown) => void) => {
      listeners.set(event, listener);
    }),
    emit: vi.fn(),
    connect: vi.fn(() => {
      socket.connected = true;
      listeners.get('connect')?.();
    }),
    disconnect: vi.fn(),
    removeAllListeners: vi.fn(),
  };
  return { listeners, socket };
});

vi.mock('@/shared/api', async () => ({
  ...(await vi.importActual<typeof SharedApiModule>('@/shared/api')),
  createLiveSocket: vi.fn(async () => socket),
}));

vi.mock('@/entities/session', async () => ({
  ...(await vi.importActual<typeof SessionModule>('@/entities/session')),
  useSession: () => ({ user: { id: 'u-1' }, isLoading: false }),
}));

vi.mock('@/shared/i18n', async () => ({
  ...(await vi.importActual<typeof I18nModule>('@/shared/i18n')),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  Link: ({ href, children, ...props }: { href: string; children: ReactNode }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

const attemptId = '11111111-1111-4111-8111-111111111111';
const finishedAt = '2026-12-08T12:00:00.000Z';

const activeDuel: DuelViewResponse = {
  slug: 'LiveSlug12',
  mode: 'live',
  status: 'in_progress',
  questionCount: 25,
  expiresAt: '2026-12-15T12:00:00.000Z',
  finishedAt: null,
  seats: [],
  me: { seat: 1, attemptId },
};

const finishedSeats = [
  { seat: 1 as const, name: 'Ali', correctCount: 2, durationMs: 9_000, result: 'win' as const },
  { seat: 2 as const, name: 'Vali', correctCount: 1, durationMs: 9_500, result: 'lose' as const },
];

const finishedDuel: DuelViewResponse = {
  ...activeDuel,
  status: 'finished',
  finishedAt,
  seats: finishedSeats.map((seat) => ({ ...seat, finished: true })),
};

describe('views/duel-room live finish', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('keeps the forfeit notice after the finished duel is refetched', async () => {
    const fetchMock = vi.fn(async () => Response.json(finishedDuel));
    vi.stubGlobal('fetch', fetchMock);
    const client = new QueryClient({
      defaultOptions: { queries: { staleTime: Infinity, retry: false } },
    });
    client.setQueryData(duelKeys.detail(activeDuel.slug), activeDuel);

    render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <QueryClientProvider client={client}>
          <DuelRoomView slug={activeDuel.slug} />
        </QueryClientProvider>
      </NextIntlClientProvider>,
    );

    await waitFor(() =>
      expect(socket.emit).toHaveBeenCalledWith(
        LIVE_CLIENT_EVENTS.JOIN,
        { slug: activeDuel.slug },
        expect.any(Function),
      ),
    );

    act(() => {
      listeners.get(LIVE_SERVER_EVENTS.STATE)?.({
        slug: activeDuel.slug,
        phase: 'finished',
        mySeat: 1,
        total: 25,
        questionIndex: null,
        question: null,
        myChoice: null,
        startsAt: null,
        nextRoundAt: null,
        expiresAt: activeDuel.expiresAt,
        serverNow: finishedAt,
        seats: [],
        finished: {
          slug: activeDuel.slug,
          status: 'finished',
          reason: 'forfeit',
          winnerSeat: 1,
          forfeitSeat: 2,
          finishedAt,
          myAttemptId: attemptId,
          seats: finishedSeats,
        },
      });
    });

    await waitFor(() =>
      expect(client.getQueryData(duelKeys.detail(activeDuel.slug))).toEqual(finishedDuel),
    );
    await act(() => new Promise((resolve) => setTimeout(resolve, 20)));

    expect(fetchMock).toHaveBeenCalled();
    expect(screen.getByRole('status')).toHaveTextContent(uzMessages.duel.forfeitWinNote);
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
  });
});
