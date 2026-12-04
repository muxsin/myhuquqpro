import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { attemptKeys, useAttemptPositionStore, type AttemptView } from '@/entities/attempt';
import { sessionKeys } from '@/entities/session';
import { resetAuthRefreshState } from '@/shared/api';
import type * as I18nModule from '@/shared/i18n';
import uzMessages from '@/shared/i18n/messages/uz.json';
import { QuizView } from './index';

const { replaceMock } = vi.hoisted(() => ({
  replaceMock: vi.fn(),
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
    useAttemptPositionStore.getState().reset();
  });

  afterEach(() => {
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

    expect(screen.getByText('Birinchi savol')).toBeInTheDocument();
    expect(screen.getByText('1 / 2')).toBeInTheDocument();

    const nextButtons = screen.getAllByRole('button', { name: uzMessages.practice.nextQuestion });
    await user.click(nextButtons[0]!);

    expect(screen.getByText('Ikkinchi savol')).toBeInTheDocument();
    expect(useAttemptPositionStore.getState().positions[activeAttempt.id]).toBe(1);
  });

  it('redirects to /natija/[attemptId] when attempt is already finished', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
    client.setQueryData(sessionKeys.me(), null);
    client.setQueryData(attemptKeys.detail(activeAttempt.id), {
      ...activeAttempt,
      status: 'finished',
    });

    render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <QueryClientProvider client={client}>
          <QuizView attemptId={activeAttempt.id} />
        </QueryClientProvider>
      </NextIntlClientProvider>,
    );

    await waitFor(() => expect(replaceMock).toHaveBeenCalledWith(`/natija/${activeAttempt.id}`));
  });
});
