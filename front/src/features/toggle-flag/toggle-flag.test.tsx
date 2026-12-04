import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { attemptKeys, type AttemptView } from '@/entities/attempt';
import { resetAuthRefreshState } from '@/shared/api';
import uzMessages from '@/shared/i18n/messages/uz.json';
import { ToggleFlagButton } from './index';

const sampleAttempt: AttemptView = {
  id: '44444444-4444-4444-8444-444444444444',
  kind: 'exam',
  mode: 'exam',
  source: null,
  retryOf: null,
  topicId: null,
  timerMinutes: 45,
  status: 'active',
  serverNow: '2026-12-04T12:00:00.000Z',
  startedAt: '2026-12-04T12:00:00.000Z',
  deadlineAt: '2026-12-04T12:45:00.000Z',
  finishedAt: null,
  questionCount: 1,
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
      text: { uz: 'Savol' },
      options: [{ uz: 'A' }, { uz: 'B' }, { uz: 'C' }, { uz: 'D' }],
      answer: null,
      flagged: false,
      answeredAt: null,
    },
  ],
};

describe('features/toggle-flag', () => {
  beforeEach(() => {
    resetAuthRefreshState();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('posts flag toggle and updates attempt cache', async () => {
    const user = userEvent.setup();
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockImplementation(() =>
          Promise.resolve(
            new Response(JSON.stringify({ position: 0, flagged: true }), { status: 200 }),
          ),
        ),
    );

    const client = new QueryClient();
    client.setQueryData(attemptKeys.detail(sampleAttempt.id), sampleAttempt);

    render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <QueryClientProvider client={client}>
          <ToggleFlagButton attemptId={sampleAttempt.id} position={0} flagged={false} />
        </QueryClientProvider>
      </NextIntlClientProvider>,
    );

    const button = screen.getByRole('button', { name: uzMessages.practice.flagQuestion });
    expect(button).toHaveAttribute('aria-pressed', 'false');

    await user.click(button);

    await waitFor(() =>
      expect(
        client.getQueryData<AttemptView>(attemptKeys.detail(sampleAttempt.id))?.items[0]?.flagged,
      ).toBe(true),
    );
  });
});
