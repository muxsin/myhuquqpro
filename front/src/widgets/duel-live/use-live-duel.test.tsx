import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { duelKeys, LIVE_CLIENT_EVENTS, LIVE_SERVER_EVENTS } from '@/entities/duel';
import { sessionKeys } from '@/entities/session';
import type * as SharedApiModule from '@/shared/api';
import { useLiveDuel } from './index';

type Listener = (...args: unknown[]) => void;

function createFakeSocket() {
  const listeners = new Map<string, Listener[]>();
  const socket = {
    connected: false,
    on: vi.fn((event: string, fn: Listener) => {
      const existing = listeners.get(event) ?? [];
      existing.push(fn);
      listeners.set(event, existing);
      return socket;
    }),
    emit: vi.fn((_event: string, _payload?: unknown, ack?: (res: unknown) => void) => {
      ack?.({ ok: true });
      return socket;
    }),
    connect: vi.fn(() => {
      socket.connected = true;
      for (const fn of listeners.get('connect') ?? []) {
        fn();
      }
      return socket;
    }),
    disconnect: vi.fn(() => {
      socket.connected = false;
      return socket;
    }),
    removeAllListeners: vi.fn(() => {
      listeners.clear();
      return socket;
    }),
    trigger(event: string, ...args: unknown[]) {
      for (const fn of listeners.get(event) ?? []) {
        fn(...args);
      }
    },
  };
  return socket;
}

const { createLiveSocketMock, refreshAuthSessionMock } = vi.hoisted(() => ({
  createLiveSocketMock: vi.fn(),
  refreshAuthSessionMock: vi.fn(),
}));

vi.mock('@/shared/api', async () => {
  const actual = await vi.importActual<typeof SharedApiModule>('@/shared/api');
  return {
    ...actual,
    createLiveSocket: createLiveSocketMock,
    refreshAuthSession: refreshAuthSessionMock,
  };
});

function HookHarness({ slug }: { slug: string }) {
  const live = useLiveDuel(slug);
  return (
    <div>
      <span data-testid="phase">{live.phase ?? 'null'}</span>
      <span data-testid="conn">{live.connectionState}</span>
      <span data-testid="choice">{live.myChoice === null ? 'none' : String(live.myChoice)}</span>
      <span data-testid="seats">{live.seats.map((s) => `${s.seat}:${s.score}`).join(',')}</span>
      <span data-testid="error">{live.errorCode ?? 'none'}</span>
      <button type="button" onClick={live.markReady}>
        ready
      </button>
      <button type="button" onClick={() => live.submitAnswer(2)}>
        answer
      </button>
      <button type="button" onClick={live.leaveDuel}>
        leave
      </button>
    </div>
  );
}

function wrap(client: QueryClient, children: ReactNode) {
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

describe('widgets/duel-live/useLiveDuel', () => {
  beforeEach(() => {
    createLiveSocketMock.mockReset();
    refreshAuthSessionMock.mockReset();
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it('connects, joins on connect/reconnect, validates events, and invalidates queries on finish', async () => {
    const fakeSocket = createFakeSocket();
    createLiveSocketMock.mockResolvedValue(fakeSocket);

    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const invalidateSpy = vi.spyOn(client, 'invalidateQueries');

    const { unmount } = render(wrap(client, <HookHarness slug="LiveSlug12" />));

    await waitFor(() =>
      expect(fakeSocket.emit).toHaveBeenCalledWith(
        LIVE_CLIENT_EVENTS.JOIN,
        { slug: 'LiveSlug12' },
        expect.any(Function),
      ),
    );
    expect(screen.getByTestId('conn')).toHaveTextContent('connected');

    // Ignores malformed server payloads.
    act(() => {
      fakeSocket.trigger(LIVE_SERVER_EVENTS.LOBBY, { bad: true });
    });
    expect(screen.getByTestId('phase')).toHaveTextContent('null');

    act(() => {
      fakeSocket.trigger(LIVE_SERVER_EVENTS.LOBBY, {
        slug: 'LiveSlug12',
        mySeat: 1,
        expiresAt: '2026-12-09T10:15:00.000Z',
        serverNow: new Date().toISOString(),
        seats: [
          { seat: 1, name: 'Ali', ready: false, connected: true },
          { seat: 2, name: 'Vali', ready: false, connected: true },
        ],
      });
    });
    expect(screen.getByTestId('phase')).toHaveTextContent('lobby');

    act(() => {
      screen.getByRole('button', { name: 'ready' }).click();
    });
    expect(fakeSocket.emit).toHaveBeenCalledWith(
      LIVE_CLIENT_EVENTS.READY,
      {},
      expect.any(Function),
    );

    act(() => {
      fakeSocket.trigger(LIVE_SERVER_EVENTS.QUESTION, {
        slug: 'LiveSlug12',
        index: 0,
        total: 25,
        topicName: { uz: 'Huquq' },
        scenarioText: null,
        text: { uz: 'Savol?' },
        options: [{ uz: '1' }, { uz: '2' }, { uz: '3' }, { uz: '4' }],
        endsAt: new Date(Date.now() + 30_000).toISOString(),
        serverNow: new Date().toISOString(),
      });
    });
    expect(screen.getByTestId('phase')).toHaveTextContent('question');

    act(() => {
      screen.getByRole('button', { name: 'answer' }).click();
    });
    expect(screen.getByTestId('choice')).toHaveTextContent('2');
    expect(fakeSocket.emit).toHaveBeenCalledWith(
      LIVE_CLIENT_EVENTS.ANSWER,
      { questionIndex: 0, choice: 2 },
      expect.any(Function),
    );

    act(() => {
      fakeSocket.trigger(LIVE_SERVER_EVENTS.PROGRESS, {
        slug: 'LiveSlug12',
        questionIndex: 0,
        roundClosed: true,
        seats: [
          {
            seat: 1,
            name: 'Ali',
            answeredCount: 1,
            score: 1,
            answeredThisRound: true,
            connected: true,
          },
          {
            seat: 2,
            name: 'Vali',
            answeredCount: 1,
            score: 0,
            answeredThisRound: true,
            connected: true,
          },
        ],
      });
    });
    expect(screen.getByTestId('phase')).toHaveTextContent('between_rounds');
    expect(screen.getByTestId('seats')).toHaveTextContent('1:1,2:0');

    // Simulate reconnect -> re-emits duel:join.
    act(() => {
      fakeSocket.trigger('disconnect', 'transport close');
    });
    expect(screen.getByTestId('conn')).toHaveTextContent('reconnecting');

    act(() => {
      fakeSocket.connect();
    });
    expect(
      fakeSocket.emit.mock.calls.filter((call) => call[0] === LIVE_CLIENT_EVENTS.JOIN),
    ).toHaveLength(2);

    act(() => {
      fakeSocket.trigger(LIVE_SERVER_EVENTS.FINISHED, {
        slug: 'LiveSlug12',
        status: 'finished',
        reason: 'completed',
        winnerSeat: 1,
        forfeitSeat: null,
        finishedAt: '2026-12-09T10:12:00.000Z',
        myAttemptId: '11111111-1111-4111-8111-111111111111',
        seats: [
          { seat: 1, name: 'Ali', correctCount: 1, durationMs: 12_000, result: 'win' },
          { seat: 2, name: 'Vali', correctCount: 0, durationMs: 25_000, result: 'lose' },
        ],
      });
    });
    expect(screen.getByTestId('phase')).toHaveTextContent('finished');
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: duelKeys.all });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: sessionKeys.me() });

    unmount();
    expect(fakeSocket.removeAllListeners).toHaveBeenCalledTimes(1);
    expect(fakeSocket.disconnect).toHaveBeenCalledTimes(1);
  });

  it('disconnects socket if unmounted before dynamic socket creation resolves', async () => {
    const fakeSocket = createFakeSocket();
    let resolveSocket!: (s: typeof fakeSocket) => void;
    createLiveSocketMock.mockReturnValue(
      new Promise((resolve) => {
        resolveSocket = resolve;
      }),
    );

    const client = new QueryClient();
    const { unmount } = render(wrap(client, <HookHarness slug="LiveSlug12" />));
    unmount();

    await act(async () => {
      resolveSocket(fakeSocket);
    });

    expect(fakeSocket.removeAllListeners).toHaveBeenCalledTimes(1);
    expect(fakeSocket.disconnect).toHaveBeenCalledTimes(1);
  });

  it('transitions to expired on GONE error and to abandoned on abandoned duel:finished', async () => {
    const fakeSocket = createFakeSocket();
    createLiveSocketMock.mockResolvedValue(fakeSocket);

    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const invalidateSpy = vi.spyOn(client, 'invalidateQueries');

    render(wrap(client, <HookHarness slug="LiveSlug12" />));

    await waitFor(() =>
      expect(fakeSocket.emit).toHaveBeenCalledWith(
        LIVE_CLIENT_EVENTS.JOIN,
        { slug: 'LiveSlug12' },
        expect.any(Function),
      ),
    );

    act(() => {
      fakeSocket.trigger(LIVE_SERVER_EVENTS.ERROR, {
        code: 'GONE',
        message: 'Duel expired',
      });
    });
    expect(screen.getByTestId('phase')).toHaveTextContent('expired');
    expect(screen.getByTestId('error')).toHaveTextContent('GONE');
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: duelKeys.all });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: sessionKeys.me() });

    act(() => {
      fakeSocket.trigger(LIVE_SERVER_EVENTS.FINISHED, {
        slug: 'LiveSlug12',
        status: 'abandoned',
        reason: 'abandoned',
        winnerSeat: null,
        forfeitSeat: null,
        finishedAt: '2026-12-09T10:12:00.000Z',
        myAttemptId: null,
        seats: [{ seat: 1, name: 'Ali', correctCount: 0, durationMs: 0, result: null }],
      });
    });
    expect(screen.getByTestId('phase')).toHaveTextContent('abandoned');
  });

  it('refreshes the session and reconnects after a server-side disconnect', async () => {
    const fakeSocket = createFakeSocket();
    createLiveSocketMock.mockResolvedValue(fakeSocket);
    refreshAuthSessionMock.mockResolvedValue(true);

    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(wrap(client, <HookHarness slug="LiveSlug12" />));

    await waitFor(() => expect(screen.getByTestId('conn')).toHaveTextContent('connected'));
    fakeSocket.emit.mockClear();
    fakeSocket.connect.mockClear();

    act(() => {
      fakeSocket.trigger('disconnect', 'io server disconnect');
      fakeSocket.trigger('disconnect', 'io server disconnect');
    });

    await waitFor(() => expect(fakeSocket.connect).toHaveBeenCalledTimes(1));
    expect(refreshAuthSessionMock).toHaveBeenCalledTimes(1);
    expect(fakeSocket.emit).toHaveBeenCalledWith(
      LIVE_CLIENT_EVENTS.JOIN,
      { slug: 'LiveSlug12' },
      expect.any(Function),
    );
    expect(screen.getByTestId('conn')).toHaveTextContent('connected');
  });

  it('sets auth_error when the session refresh fails after a server-side disconnect', async () => {
    const fakeSocket = createFakeSocket();
    createLiveSocketMock.mockResolvedValue(fakeSocket);
    refreshAuthSessionMock.mockResolvedValue(false);

    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const invalidateSpy = vi.spyOn(client, 'invalidateQueries');
    render(wrap(client, <HookHarness slug="LiveSlug12" />));

    await waitFor(() => expect(screen.getByTestId('conn')).toHaveTextContent('connected'));
    fakeSocket.connect.mockClear();

    act(() => {
      fakeSocket.trigger('disconnect', 'io server disconnect');
    });

    await waitFor(() => expect(screen.getByTestId('conn')).toHaveTextContent('auth_error'));
    expect(fakeSocket.connect).not.toHaveBeenCalled();
    expect(screen.getByTestId('error')).toHaveTextContent('UNAUTHORIZED');
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: sessionKeys.me() });
  });

  it('keeps reconnecting without a refresh for other disconnect reasons', async () => {
    const fakeSocket = createFakeSocket();
    createLiveSocketMock.mockResolvedValue(fakeSocket);

    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(wrap(client, <HookHarness slug="LiveSlug12" />));

    await waitFor(() => expect(screen.getByTestId('conn')).toHaveTextContent('connected'));

    act(() => {
      fakeSocket.trigger('disconnect', 'transport close');
    });

    expect(screen.getByTestId('conn')).toHaveTextContent('reconnecting');
    expect(refreshAuthSessionMock).not.toHaveBeenCalled();
  });
});
