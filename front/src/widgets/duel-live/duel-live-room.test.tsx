import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { DuelViewResponse } from '@/entities/duel';
import type * as I18nModule from '@/shared/i18n';
import uzMessages from '@/shared/i18n/messages/uz.json';
import { DuelLiveRoom, type UseLiveDuelResult } from './index';

const { useLiveDuelMock } = vi.hoisted(() => ({
  useLiveDuelMock: vi.fn<() => UseLiveDuelResult>(),
}));

vi.mock('./model/use-live-duel', () => ({
  useLiveDuel: useLiveDuelMock,
}));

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

const baseDuel: DuelViewResponse = {
  slug: 'LiveSlug12',
  mode: 'live',
  status: 'waiting',
  questionCount: 25,
  expiresAt: '2026-12-09T10:15:00.000Z',
  finishedAt: null,
  seats: [],
  me: { seat: 1, attemptId: null },
};

function makeState(overrides: Partial<UseLiveDuelResult> = {}): UseLiveDuelResult {
  return {
    connectionState: 'connected',
    phase: 'lobby',
    mySeat: 1,
    total: 25,
    question: null,
    myChoice: null,
    roundClosed: false,
    startsAt: null,
    nextRoundAt: null,
    expiresAt: '2026-12-09T10:15:00.000Z',
    clockOffsetMs: 0,
    seats: [
      {
        seat: 1,
        name: 'Ali',
        ready: false,
        connected: true,
        reconnectBy: null,
        answeredCount: 0,
        score: 0,
        answeredThisRound: false,
      },
      {
        seat: 2,
        name: 'Vali',
        ready: true,
        connected: true,
        reconnectBy: null,
        answeredCount: 0,
        score: 0,
        answeredThisRound: false,
      },
    ],
    finished: null,
    readyPending: false,
    answerPending: false,
    leavePending: false,
    errorCode: null,
    markReady: vi.fn(),
    submitAnswer: vi.fn(),
    leaveDuel: vi.fn(),
    reconnect: vi.fn(),
    ...overrides,
  };
}

function renderLiveRoom(state: UseLiveDuelResult, withResultSlot = true) {
  useLiveDuelMock.mockReturnValue(state);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <NextIntlClientProvider locale="uz" messages={uzMessages}>
      <QueryClientProvider client={client}>
        <DuelLiveRoom
          duel={baseDuel}
          renderResult={
            withResultSlot
              ? (finishedDuel) => (
                  <div data-testid="duel-result-slot">
                    {finishedDuel.status}:{finishedDuel.seats.map((s) => s.correctCount).join(',')}
                  </div>
                )
              : undefined
          }
        />
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
}

function expectSoleHeading(name: string) {
  expect(screen.getByRole('heading', { level: 1, name })).toBeInTheDocument();
  expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
}

describe('widgets/duel-live/DuelLiveRoom', () => {
  it('keeps a level 1 heading when the socket rejects the session', () => {
    renderLiveRoom(makeState({ phase: null, connectionState: 'auth_error' }));

    expectSoleHeading(uzMessages.duel.title);
  });

  beforeEach(() => {
    useLiveDuelMock.mockReset();
  });

  it('renders lobby with players, ready status, and share box when waiting for opponent', () => {
    const state = makeState({
      seats: [
        {
          seat: 1,
          name: 'Ali',
          ready: false,
          connected: true,
          reconnectBy: null,
          answeredCount: 0,
          score: 0,
          answeredThisRound: false,
        },
      ],
    });
    renderLiveRoom(state);

    expectSoleHeading(uzMessages.duel.liveLobbyTitle);
    expect(screen.getByText('Ali (Siz)')).toBeInTheDocument();
    expect(screen.getByLabelText(uzMessages.duel.shareLinkLabel)).toBeInTheDocument();
    const readyButton = screen.getByRole('button', { name: uzMessages.duel.readyButton });
    expect(readyButton).toBeInTheDocument();
    expect(readyButton.className).toContain('bg-secondary');
  });

  it('triggers markReady in lobby when clicking Ready', async () => {
    const user = userEvent.setup();
    const markReady = vi.fn();
    renderLiveRoom(makeState({ markReady }));

    const readyButton = screen.getByRole('button', { name: uzMessages.duel.readyButton });
    expect(readyButton.className).toContain('bg-primary');
    await user.click(readyButton);
    expect(markReady).toHaveBeenCalledTimes(1);
  });

  it('renders countdown phase with timer and player names', () => {
    renderLiveRoom(
      makeState({
        phase: 'countdown',
        startsAt: new Date(Date.now() + 3_000).toISOString(),
      }),
    );

    expectSoleHeading(uzMessages.duel.countdownTitle);
    expect(screen.getByRole('timer')).toBeInTheDocument();
    expect(screen.getByText('Ali (Siz)')).toBeInTheDocument();
    expect(screen.getByText('Vali')).toBeInTheDocument();
  });

  it('renders LiveQuestion + DuelScoreboard, supports keyboard 1-4/A-D, locks after answer, and confirms leave', async () => {
    const user = userEvent.setup();
    const submitAnswer = vi.fn();
    const leaveDuel = vi.fn();
    const question = {
      slug: 'LiveSlug12',
      index: 0,
      total: 25,
      topicName: { uz: 'Konstitutsiya' },
      scenarioText: null,
      text: { uz: 'Oʻzbekiston Respublikasi Konstitutsiyasi qachon qabul qilingan?' },
      options: [{ uz: '1991-yil' }, { uz: '1992-yil' }, { uz: '1993-yil' }, { uz: '1994-yil' }] as [
        { uz: string },
        { uz: string },
        { uz: string },
        { uz: string },
      ],
      endsAt: new Date(Date.now() + 25_000).toISOString(),
      serverNow: new Date().toISOString(),
    };

    const { rerender } = renderLiveRoom(
      makeState({
        phase: 'question',
        question,
        submitAnswer,
        leaveDuel,
      }),
    );

    expectSoleHeading(uzMessages.duel.title);

    await user.keyboard('2');
    expect(submitAnswer).toHaveBeenCalledWith(1);

    await user.keyboard('d');
    expect(submitAnswer).toHaveBeenCalledWith(3);

    // Rerender with myChoice set -> options locked and waiting text shown.
    useLiveDuelMock.mockReturnValue(
      makeState({
        phase: 'question',
        question,
        myChoice: 1,
        submitAnswer,
        leaveDuel,
      }),
    );
    rerender(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <QueryClientProvider client={new QueryClient()}>
          <DuelLiveRoom
            duel={baseDuel}
            renderResult={(finishedDuel) => (
              <div data-testid="duel-result-slot">{finishedDuel.status}</div>
            )}
          />
        </QueryClientProvider>
      </NextIntlClientProvider>,
    );

    expect(screen.getByText(uzMessages.duel.answerLocked)).toBeInTheDocument();
    const optionButtons = screen
      .getAllByRole('button')
      .filter((btn) => btn.hasAttribute('aria-pressed'));
    expect(optionButtons).toHaveLength(4);
    for (const btn of optionButtons) {
      expect(btn).toBeDisabled();
    }

    await user.click(screen.getByRole('button', { name: uzMessages.duel.leaveButton }));
    expect(screen.getByText(uzMessages.duel.leaveConfirmTitle)).toBeInTheDocument();
    const confirmButtons = screen.getAllByRole('button', { name: uzMessages.duel.leaveButton });
    const confirmButton = confirmButtons.at(-1);
    if (!confirmButton) {
      throw new Error('Confirm leave button missing');
    }
    await user.click(confirmButton);
    expect(leaveDuel).toHaveBeenCalledTimes(1);
  });

  it('renders ReconnectBanner when reconnecting or opponent disconnected', () => {
    renderLiveRoom(
      makeState({
        connectionState: 'reconnecting',
        seats: [
          {
            seat: 1,
            name: 'Ali',
            ready: true,
            connected: true,
            reconnectBy: null,
            answeredCount: 1,
            score: 1,
            answeredThisRound: true,
          },
          {
            seat: 2,
            name: 'Vali',
            ready: true,
            connected: false,
            reconnectBy: new Date(Date.now() + 20_000).toISOString(),
            answeredCount: 0,
            score: 0,
            answeredThisRound: false,
          },
        ],
      }),
    );

    expect(screen.getByText(uzMessages.duel.reconnectingTitle)).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: uzMessages.duel.reconnectButton }),
    ).toBeInTheDocument();
  });

  it('renders result slot and /natija/[myAttemptId] link when finished', () => {
    renderLiveRoom(
      makeState({
        phase: 'finished',
        finished: {
          slug: 'LiveSlug12',
          status: 'finished',
          reason: 'forfeit',
          winnerSeat: 1,
          forfeitSeat: 2,
          finishedAt: '2026-12-09T10:12:00.000Z',
          myAttemptId: '55555555-5555-4555-8555-555555555555',
          seats: [
            { seat: 1, name: 'Ali', correctCount: 14, durationMs: 140_000, result: 'win' },
            { seat: 2, name: 'Vali', correctCount: 10, durationMs: 190_000, result: 'lose' },
          ],
        },
      }),
    );

    expect(screen.getByText(uzMessages.duel.forfeitWinNote)).toBeInTheDocument();
    expect(screen.getByTestId('duel-result-slot')).toHaveTextContent('finished:14,10');
    expect(screen.getByRole('link', { name: uzMessages.duel.viewMyResult })).toHaveAttribute(
      'href',
      '/natija/55555555-5555-4555-8555-555555555555',
    );
  });

  it('renders fallback finished summary when renderResult slot is not provided', () => {
    renderLiveRoom(
      makeState({
        phase: 'finished',
        finished: {
          slug: 'LiveSlug12',
          status: 'finished',
          reason: 'completed',
          winnerSeat: 1,
          forfeitSeat: null,
          finishedAt: '2026-12-09T10:12:00.000Z',
          myAttemptId: null,
          seats: [
            { seat: 1, name: 'Ali', correctCount: 20, durationMs: 140_000, result: 'win' },
            { seat: 2, name: 'Vali', correctCount: 18, durationMs: 190_000, result: 'lose' },
          ],
        },
      }),
      false,
    );

    expectSoleHeading(uzMessages.duel.outcomeFinishedTitle);
    expect(screen.getByText('20 / 25')).toBeInTheDocument();
  });

  it('keeps youTag in a shrink-0 span inside min-w-0 scoreboard card for long names', () => {
    const longName = 'VeryLongPlayerNameThatCouldOverflowNarrowMobileViewports12345';
    renderLiveRoom(
      makeState({
        phase: 'question',
        seats: [
          {
            seat: 1,
            name: longName,
            ready: true,
            connected: true,
            reconnectBy: null,
            answeredCount: 1,
            score: 1,
            answeredThisRound: true,
          },
          {
            seat: 2,
            name: 'Opponent',
            ready: true,
            connected: true,
            reconnectBy: null,
            answeredCount: 0,
            score: 0,
            answeredThisRound: false,
          },
        ],
        question: {
          slug: 'LiveSlug12',
          index: 0,
          total: 25,
          topicName: null,
          scenarioText: null,
          text: { uz: 'Savol?' },
          options: [{ uz: 'A' }, { uz: 'B' }, { uz: 'C' }, { uz: 'D' }],
          endsAt: new Date(Date.now() + 25_000).toISOString(),
          serverNow: new Date().toISOString(),
        },
      }),
    );

    const nameEl = screen.getByText(longName);
    const youEl = screen.getByText(uzMessages.duel.youTag);
    expect(nameEl.className).toContain('truncate');
    expect(youEl.className).toContain('shrink-0');
    expect(nameEl.closest('[class*="min-w-0"]')).not.toBeNull();
  });

  it('syncs countdown immediately when opponent disconnects after mount', () => {
    vi.useFakeTimers();
    const t0 = new Date('2026-12-09T10:00:00.000Z').getTime();
    vi.setSystemTime(t0);

    const { rerender } = renderLiveRoom(
      makeState({
        phase: 'question',
        question: {
          slug: 'LiveSlug12',
          index: 0,
          total: 25,
          topicName: null,
          scenarioText: null,
          text: { uz: 'Savol?' },
          options: [{ uz: 'A' }, { uz: 'B' }, { uz: 'C' }, { uz: 'D' }],
          endsAt: new Date(t0 + 30_000).toISOString(),
          serverNow: new Date(t0).toISOString(),
        },
      }),
    );

    // Advance 3s before opponent disconnects.
    vi.setSystemTime(t0 + 3_000);
    useLiveDuelMock.mockReturnValue(
      makeState({
        phase: 'question',
        seats: [
          {
            seat: 1,
            name: 'Ali',
            ready: true,
            connected: true,
            reconnectBy: null,
            answeredCount: 0,
            score: 0,
            answeredThisRound: false,
          },
          {
            seat: 2,
            name: 'Vali',
            ready: true,
            connected: false,
            reconnectBy: new Date(t0 + 33_000).toISOString(),
            answeredCount: 0,
            score: 0,
            answeredThisRound: false,
          },
        ],
        question: {
          slug: 'LiveSlug12',
          index: 0,
          total: 25,
          topicName: null,
          scenarioText: null,
          text: { uz: 'Savol?' },
          options: [{ uz: 'A' }, { uz: 'B' }, { uz: 'C' }, { uz: 'D' }],
          endsAt: new Date(t0 + 30_000).toISOString(),
          serverNow: new Date(t0 + 3_000).toISOString(),
        },
      }),
    );

    rerender(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <QueryClientProvider client={new QueryClient()}>
          <DuelLiveRoom duel={baseDuel} />
        </QueryClientProvider>
      </NextIntlClientProvider>,
    );

    expect(
      screen.getByText('Vali aloqadan uzildi. Qayta ulanish uchun 30 s qoldi.'),
    ).toBeInTheDocument();
    vi.useRealTimers();
  });

  it('renders the localized text for a known error code', () => {
    renderLiveRoom(makeState({ errorCode: 'RATE_LIMITED' }));

    expect(screen.getByRole('alert')).toHaveTextContent(uzMessages.duel.errors.liveRateLimited);
    expect(screen.queryByText('Too many socket events')).not.toBeInTheDocument();
  });

  it('falls back to the generic message for an unknown error code', () => {
    renderLiveRoom(makeState({ phase: null, mySeat: null, errorCode: 'SOMETHING_NEW' }));

    expect(screen.getByText(uzMessages.duel.errors.socketError)).toBeInTheDocument();
  });

  it('renders abandoned card when phase is abandoned', () => {
    renderLiveRoom(
      makeState({
        phase: 'abandoned',
        finished: {
          slug: 'LiveSlug12',
          status: 'abandoned',
          reason: 'abandoned',
          winnerSeat: null,
          forfeitSeat: null,
          finishedAt: '2026-12-09T10:12:00.000Z',
          myAttemptId: null,
          seats: [{ seat: 1, name: 'Ali', correctCount: 0, durationMs: 0, result: null }],
        },
      }),
    );

    expectSoleHeading(uzMessages.duel.abandonedTitle);
    expect(screen.getByText(uzMessages.duel.abandonedDescription)).toBeInTheDocument();
    expect(screen.queryByText(uzMessages.duel.outcomeFinishedTitle)).not.toBeInTheDocument();
  });
});
