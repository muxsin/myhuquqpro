import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  attemptKeys,
  leaderboardKeys,
  notebookKeys,
  resultsKeys,
  useAttemptPositionStore,
  type AttemptView,
} from '@/entities/attempt';
import { sessionKeys } from '@/entities/session';
import { resetAuthRefreshState } from '@/shared/api';
import type * as I18nModule from '@/shared/i18n';
import uzMessages from '@/shared/i18n/messages/uz.json';
import { FinishAttemptButton } from './index';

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

const finishedAttempt: AttemptView = {
  id: '55555555-5555-4555-8555-555555555555',
  kind: 'exam',
  mode: 'exam',
  source: null,
  retryOf: null,
  topicId: null,
  timerMinutes: 45,
  status: 'finished',
  serverNow: '2026-12-04T12:20:00.000Z',
  startedAt: '2026-12-04T12:00:00.000Z',
  deadlineAt: '2026-12-04T12:45:00.000Z',
  finishedAt: '2026-12-04T12:20:00.000Z',
  questionCount: 10,
  correctCount: 8,
  percent: 80,
  grade: 'A',
  coinsAwarded: 20,
  xpAwarded: 20,
  items: [],
};

describe('features/finish-attempt', () => {
  beforeEach(() => {
    resetAuthRefreshState();
    replaceMock.mockReset();
    useAttemptPositionStore.getState().reset();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('shows unanswered count in ConfirmDialog, finishes attempt, invalidates caches, and navigates', async () => {
    const user = userEvent.setup();
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockImplementation(() =>
          Promise.resolve(new Response(JSON.stringify(finishedAttempt), { status: 200 })),
        ),
    );

    const client = new QueryClient();
    const invalidateSpy = vi.spyOn(client, 'invalidateQueries');
    useAttemptPositionStore.getState().setPosition(finishedAttempt.id, 3);

    render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <QueryClientProvider client={client}>
          <FinishAttemptButton attemptId={finishedAttempt.id} unansweredCount={2} />
        </QueryClientProvider>
      </NextIntlClientProvider>,
    );

    await user.click(screen.getByRole('button', { name: uzMessages.practice.finishButton }));

    expect(
      await screen.findByText('2 ta savolga javob berilmadi. Baribir yakunlaysizmi?'),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: uzMessages.practice.finishConfirm }));

    await waitFor(() => expect(replaceMock).toHaveBeenCalledWith(`/natija/${finishedAttempt.id}`));
    expect(useAttemptPositionStore.getState().positions[finishedAttempt.id]).toBeUndefined();
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: attemptKeys.active() });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: sessionKeys.me() });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: leaderboardKeys.all });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: resultsKeys.all });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: notebookKeys.all });
  });
});
