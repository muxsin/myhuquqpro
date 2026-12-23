import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { attemptKeys, useAttemptPositionStore, type AttemptView } from '@/entities/attempt';
import { duelKeys, type DuelViewResponse } from '@/entities/duel';
import { sessionKeys } from '@/entities/session';
import { resetAuthRefreshState } from '@/shared/api';
import type * as I18nModule from '@/shared/i18n';
import uzMessages from '@/shared/i18n/messages/uz.json';
import { QuizView } from './index';

const { replaceMock, toastErrorMock, toastInfoMock } = vi.hoisted(() => ({
  replaceMock: vi.fn(),
  toastErrorMock: vi.fn(),
  toastInfoMock: vi.fn(),
}));

vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    info: toastInfoMock,
    error: toastErrorMock,
  },
}));

vi.mock('@/shared/i18n', async () => {
  const actual = await vi.importActual<typeof I18nModule>('@/shared/i18n');
  return {
    ...actual,
    useRouter: () => ({ replace: replaceMock, push: vi.fn() }),
  };
});

const activeAttempt: AttemptView = {
  id: '99999999-9999-4999-8999-999999999999',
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
  questionCount: 2,
  correctCount: 0,
  percent: null,
  grade: null,
  coinsAwarded: 0,
  xpAwarded: 0,
  items: [
    {
      position: 0,
      questionId: 'q-1',
      topicId: 'constitution',
      topicName: { uz: 'Konstitutsiya' },
      type: 'mcq',
      section: null,
      scenarioText: null,
      text: { uz: 'Birinchi savol' },
      options: [{ uz: 'A1' }, { uz: 'B1' }, { uz: 'C1' }, { uz: 'D1' }],
      answer: null,
      flagged: false,
      answeredAt: null,
    },
    {
      position: 1,
      questionId: 'q-2',
      topicId: 'constitution',
      topicName: { uz: 'Konstitutsiya' },
      type: 'mcq',
      section: null,
      scenarioText: null,
      text: { uz: 'Ikkinchi savol' },
      options: [{ uz: 'A2' }, { uz: 'B2' }, { uz: 'C2' }, { uz: 'D2' }],
      answer: null,
      flagged: false,
      answeredAt: null,
    },
  ],
};

describe('views/quiz', () => {
  beforeEach(() => {
    resetAuthRefreshState();
    replaceMock.mockReset();
    toastErrorMock.mockReset();
    toastInfoMock.mockReset();
    useAttemptPositionStore.getState().reset();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('renders ExamBar and QuestionCard and syncs navigation via Zustand position store', async () => {
    const user = userEvent.setup();
    const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
    client.setQueryData(sessionKeys.me(), null);
    client.setQueryData(attemptKeys.detail(activeAttempt.id), activeAttempt);

    render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <QueryClientProvider client={client}>
          <QuizView attemptId={activeAttempt.id} />
        </QueryClientProvider>
      </NextIntlClientProvider>,
    );

    expect(
      screen.getByRole('heading', { level: 1, name: uzMessages.testsViews.quiz.title }),
    ).toBeInTheDocument();
    expect(screen.getByText('Birinchi savol')).toBeInTheDocument();
    expect(screen.getByText('1 / 2')).toBeInTheDocument();

    const desktopNextButton = screen.getByRole('button', {
      name: uzMessages.practice.nextQuestion,
    });
    const mobilePrevButton = screen.getByRole('button', {
      name: uzMessages.practice.previousShort,
    });
    const mobileNextButton = screen.getByRole('button', { name: uzMessages.practice.nextShort });

    expect(mobilePrevButton).toHaveClass('flex-1');
    expect(mobileNextButton).toHaveClass('flex-1');
    expect(screen.getByText(uzMessages.practice.nextShort)).not.toHaveClass('truncate');
    await user.click(desktopNextButton);

    expect(screen.getByText('Ikkinchi savol')).toBeInTheDocument();
    expect(useAttemptPositionStore.getState().positions[activeAttempt.id]).toBe(1);
  });

  it('redirects to /natija/[attemptId] and refetches the session for a closed attempt', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
    client.setQueryData(sessionKeys.me(), null);
    client.setQueryData(attemptKeys.detail(activeAttempt.id), {
      ...activeAttempt,
      status: 'expired',
    });

    render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <QueryClientProvider client={client}>
          <QuizView attemptId={activeAttempt.id} />
        </QueryClientProvider>
      </NextIntlClientProvider>,
    );

    await waitFor(() => expect(replaceMock).toHaveBeenCalledWith(`/natija/${activeAttempt.id}`));
    expect(client.getQueryState(sessionKeys.me())?.isInvalidated).toBe(true);
  });

  it('preserves initial saved state from item.isSaved on refresh', () => {
    const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
    client.setQueryData(sessionKeys.me(), null);
    client.setQueryData(attemptKeys.detail(activeAttempt.id), {
      ...activeAttempt,
      items: [{ ...activeAttempt.items[0]!, isSaved: true }, activeAttempt.items[1]!],
    });

    render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <QueryClientProvider client={client}>
          <QuizView attemptId={activeAttempt.id} />
        </QueryClientProvider>
      </NextIntlClientProvider>,
    );

    const saveButton = screen.getByRole('button', { name: uzMessages.practice.unsaveQuestion });
    expect(saveButton).toHaveAttribute('aria-pressed', 'true');
  });

  it('handles failed finish on time up without unhandled rejection and allows retry', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-04T12:00:00.000Z'));

    let shouldFail = true;
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation(() => {
        if (shouldFail) {
          return Promise.resolve(
            new Response(JSON.stringify({ error: { code: 'INTERNAL', message: 'Failed' } }), {
              status: 500,
            }),
          );
        }
        return Promise.resolve(
          new Response(
            JSON.stringify({
              ...activeAttempt,
              status: 'finished',
              finishedAt: '2026-12-04T12:00:02.000Z',
              percent: 50,
              grade: 'C',
            }),
            { status: 200 },
          ),
        );
      }),
    );

    const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
    client.setQueryData(sessionKeys.me(), null);
    client.setQueryData(attemptKeys.detail(activeAttempt.id), {
      ...activeAttempt,
      deadlineAt: '2026-12-04T12:00:02.000Z',
    });

    render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <QueryClientProvider client={client}>
          <QuizView attemptId={activeAttempt.id} />
        </QueryClientProvider>
      </NextIntlClientProvider>,
    );

    await act(async () => {
      vi.advanceTimersByTime(2000);
      await Promise.resolve();
    });

    vi.useRealTimers();

    await waitFor(() =>
      expect(toastErrorMock).toHaveBeenCalledWith(uzMessages.practice.errors.finishFailed),
    );
    const retryButton = await screen.findByRole('button', { name: uzMessages.common.retry });

    shouldFail = false;
    const user = userEvent.setup();
    await user.click(retryButton);

    await waitFor(() => expect(replaceMock).toHaveBeenCalledWith(`/natija/${activeAttempt.id}`));
  });

  it('shows exam time-up toast, finishes attempt, and navigates to /natija/[id] at 00:00', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-04T12:00:00.000Z'));

    const examAttempt: AttemptView = {
      ...activeAttempt,
      kind: 'exam',
      mode: 'exam',
      topicId: null,
      timerMinutes: 90,
      deadlineAt: '2026-12-04T12:00:02.000Z',
      items: [
        { ...activeAttempt.items[0]!, section: 'y1' },
        { ...activeAttempt.items[1]!, section: 'y1' },
      ],
    };

    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation(() =>
        Promise.resolve(
          new Response(
            JSON.stringify({
              ...examAttempt,
              status: 'finished',
              finishedAt: '2026-12-04T12:00:02.000Z',
              percent: 50,
              grade: 'C',
            }),
            { status: 200 },
          ),
        ),
      ),
    );

    const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
    client.setQueryData(sessionKeys.me(), null);
    client.setQueryData(attemptKeys.detail(examAttempt.id), examAttempt);

    render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <QueryClientProvider client={client}>
          <QuizView attemptId={examAttempt.id} />
        </QueryClientProvider>
      </NextIntlClientProvider>,
    );

    expect(screen.getByLabelText('0 / 2 javob berildi')).toHaveTextContent('0 / 2');

    await act(async () => {
      vi.advanceTimersByTime(2000);
      await Promise.resolve();
    });

    vi.useRealTimers();

    await waitFor(() => expect(toastInfoMock).toHaveBeenCalledWith(uzMessages.practice.examTimeUp));
    await waitFor(() => expect(replaceMock).toHaveBeenCalledWith(`/natija/${examAttempt.id}`));
  });

  it('renders 1v1: <p1> vs <p2> heading safely for duel attempts', () => {
    const duelAttempt: AttemptView = {
      ...activeAttempt,
      kind: 'duel',
      mode: 'exam',
      topicId: null,
      timerMinutes: 0,
      duel: { slug: 'Abc1234567' },
    };
    const xssOpponent = '<script>alert(1)</script>';
    const duelData: DuelViewResponse = {
      slug: 'Abc1234567',
      mode: 'link',
      status: 'in_progress',
      questionCount: 25,
      expiresAt: '2026-12-15T12:00:00.000Z',
      finishedAt: null,
      seats: [
        {
          seat: 1,
          name: 'Ali',
          finished: true,
          correctCount: 20,
          durationMs: 250_000,
          result: null,
        },
        {
          seat: 2,
          name: xssOpponent,
          finished: false,
          correctCount: null,
          durationMs: null,
          result: null,
        },
      ],
      me: {
        seat: 2,
        attemptId: duelAttempt.id,
      },
    };

    const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
    client.setQueryData(sessionKeys.me(), null);
    client.setQueryData(attemptKeys.detail(duelAttempt.id), duelAttempt);
    client.setQueryData(duelKeys.detail('Abc1234567'), duelData);

    const { container } = render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <QueryClientProvider client={client}>
          <QuizView attemptId={duelAttempt.id} />
        </QueryClientProvider>
      </NextIntlClientProvider>,
    );

    expect(
      screen.getByRole('heading', { level: 1, name: `1v1: Ali vs ${xssOpponent}` }),
    ).toBeInTheDocument();
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(container.querySelector('script')).toBeNull();
  });
});
