import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, renderHook, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { attemptKeys, type AttemptItemView, type AttemptView } from '@/entities/attempt';
import { resetAuthRefreshState } from '@/shared/api';
import uzMessages from '@/shared/i18n/messages/uz.json';
import { useAnswerQuestion } from './index';

const baseItem: AttemptItemView = {
  position: 0,
  questionId: 'q-1',
  topicId: 'constitution',
  topicName: { uz: 'Konstitutsiya' },
  type: 'mcq',
  section: null,
  scenarioText: null,
  text: { uz: 'Savol' },
  options: [{ uz: 'A' }, { uz: 'B' }, { uz: 'C' }, { uz: 'D' }],
  answer: null,
  flagged: false,
  answeredAt: null,
};

const baseAttempt: AttemptView = {
  id: '33333333-3333-4333-8333-333333333333',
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
  questionCount: 1,
  correctCount: 0,
  percent: null,
  grade: null,
  coinsAwarded: 0,
  xpAwarded: 0,
  items: [baseItem],
};

function createWrapper(client: QueryClient) {
  return function Wrapper({ children }: { children: ReactNode }) {
    return (
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      </NextIntlClientProvider>
    );
  };
}

describe('features/answer-question', () => {
  beforeEach(() => {
    resetAuthRefreshState();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('keeps pending answer on network failure and succeeds on retry', async () => {
    let failNext = true;
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation(() => {
        if (failNext) {
          return Promise.reject(new TypeError('Offline'));
        }
        return Promise.resolve(
          new Response(
            JSON.stringify({
              position: 0,
              answeredAt: '2026-12-04T12:01:00.000Z',
              isCorrect: true,
              correctIndex: 1,
              displayAnswer: null,
              explanation: { uz: 'Izoh' },
            }),
            { status: 200 },
          ),
        );
      }),
    );

    const client = new QueryClient();
    client.setQueryData(attemptKeys.detail(baseAttempt.id), baseAttempt);

    const { result } = renderHook(
      () =>
        useAnswerQuestion({
          attemptId: baseAttempt.id,
          mode: 'practice',
          item: baseItem,
        }),
      { wrapper: createWrapper(client) },
    );

    act(() => {
      result.current.selectMcqOption(1);
    });

    await waitFor(() =>
      expect(result.current.networkError).toBe(uzMessages.practice.errors.networkAnswer),
    );
    expect(result.current.selectedIndex).toBe(1);
    expect(result.current.pendingAnswer).toEqual({ selectedIndex: 1 });

    failNext = false;
    act(() => {
      result.current.retry();
    });

    await waitFor(() => expect(result.current.networkError).toBeNull());
    const cached = client.getQueryData<AttemptView>(attemptKeys.detail(baseAttempt.id));
    expect(cached?.items[0]?.isCorrect).toBe(true);
    expect(cached?.items[0]?.correctIndex).toBe(1);
  });

  it('handles keyboard shortcuts 1-4/A-D and Enter while ignoring editable focus', async () => {
    const user = userEvent.setup();
    const onNext = vi.fn();
    const fetchMock = vi.fn().mockImplementation(() =>
      Promise.resolve(
        new Response(
          JSON.stringify({
            position: 0,
            answeredAt: '2026-12-04T12:01:00.000Z',
            isCorrect: true,
            correctIndex: 1,
            displayAnswer: null,
            explanation: null,
          }),
          { status: 200 },
        ),
      ),
    );
    vi.stubGlobal('fetch', fetchMock);

    const client = new QueryClient();
    client.setQueryData(attemptKeys.detail(baseAttempt.id), baseAttempt);

    function Harness({ item }: { item: AttemptItemView }) {
      useAnswerQuestion({
        attemptId: baseAttempt.id,
        mode: 'practice',
        item,
        onNext,
      });
      return <input aria-label="Text input" />;
    }

    const { rerender } = render(<Harness item={baseItem} />, { wrapper: createWrapper(client) });

    const input = screen.getByLabelText('Text input');
    await user.click(input);
    await user.keyboard('b');
    expect(fetchMock).not.toHaveBeenCalled();

    input.blur();
    await user.keyboard('b');
    await waitFor(() => expect(fetchMock).toHaveBeenCalledOnce());

    rerender(
      <Harness
        item={{
          ...baseItem,
          answer: { selectedIndex: 1 },
          answeredAt: '2026-12-04T12:01:00.000Z',
          isCorrect: true,
        }}
      />,
    );

    await user.keyboard('{Enter}');
    expect(onNext).toHaveBeenCalledOnce();
  });
});
