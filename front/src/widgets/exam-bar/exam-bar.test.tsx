import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AttemptItemView } from '@/entities/attempt';
import type * as I18nModule from '@/shared/i18n';
import uzMessages from '@/shared/i18n/messages/uz.json';
import { ExamBar } from './index';

vi.mock('@/shared/i18n', async () => {
  const actual = await vi.importActual<typeof I18nModule>('@/shared/i18n');
  return {
    ...actual,
    useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  };
});

const items: AttemptItemView[] = [
  {
    position: 0,
    questionId: 'q-1',
    topicId: null,
    topicName: null,
    type: 'mcq',
    section: null,
    scenarioText: null,
    text: { uz: 'Q1' },
    options: [{ uz: 'A' }, { uz: 'B' }, { uz: 'C' }, { uz: 'D' }],
    answer: { selectedIndex: 0 },
    flagged: false,
    answeredAt: '2026-12-04T12:00:10.000Z',
  },
  {
    position: 1,
    questionId: 'q-2',
    topicId: null,
    topicName: null,
    type: 'mcq',
    section: null,
    scenarioText: null,
    text: { uz: 'Q2' },
    options: [{ uz: 'A' }, { uz: 'B' }, { uz: 'C' }, { uz: 'D' }],
    answer: null,
    flagged: true,
    answeredAt: null,
  },
  {
    position: 2,
    questionId: 'q-3',
    topicId: null,
    topicName: null,
    type: 'mcq',
    section: null,
    scenarioText: null,
    text: { uz: 'Q3' },
    options: [{ uz: 'A' }, { uz: 'B' }, { uz: 'C' }, { uz: 'D' }],
    answer: null,
    flagged: false,
    answeredAt: null,
  },
];

describe('widgets/exam-bar', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('hides timer when deadlineAt is null and renders question map states', async () => {
    vi.useRealTimers();
    const user = userEvent.setup();
    const onSelectPosition = vi.fn();

    render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <QueryClientProvider client={new QueryClient()}>
          <ExamBar
            attemptId="a-1"
            items={items}
            currentPosition={0}
            serverNow="2026-12-04T12:00:00.000Z"
            deadlineAt={null}
            onSelectPosition={onSelectPosition}
          />
        </QueryClientProvider>
      </NextIntlClientProvider>,
    );

    expect(screen.queryByLabelText(/Qolgan vaqt/)).not.toBeInTheDocument();
    expect(screen.getByLabelText('1 / 3 javob berildi')).toHaveTextContent('1 / 3');

    const q1 = screen.getByRole('button', { name: '1-savol' });
    const q2 = screen.getByRole('button', { name: '2-savol' });
    const q3 = screen.getByRole('button', { name: '3-savol' });

    expect(q1).toHaveAttribute('data-state', 'current');
    expect(q2).toHaveAttribute('data-state', 'flagged');
    expect(q3).toHaveAttribute('data-state', 'empty');

    await user.click(q2);
    expect(onSelectPosition).toHaveBeenCalledWith(1);
  });

  it('counts down using serverNow offset and fires onTimeUp once at zero', () => {
    const serverNow = '2026-12-04T12:00:00.000Z';
    const deadlineAt = '2026-12-04T12:00:03.000Z';
    vi.setSystemTime(new Date('2026-12-04T12:00:00.000Z'));

    const onTimeUp = vi.fn();

    render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <QueryClientProvider client={new QueryClient()}>
          <ExamBar
            attemptId="a-1"
            items={items}
            currentPosition={0}
            serverNow={serverNow}
            deadlineAt={deadlineAt}
            onSelectPosition={vi.fn()}
            onTimeUp={onTimeUp}
          />
        </QueryClientProvider>
      </NextIntlClientProvider>,
    );

    expect(screen.getByText('00:03')).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(3000);
    });

    expect(screen.getByText('00:00')).toBeInTheDocument();
    expect(onTimeUp).toHaveBeenCalledOnce();

    act(() => {
      vi.advanceTimersByTime(2000);
    });
    expect(onTimeUp).toHaveBeenCalledOnce();
  });

  it('unlocks and exposes retry when onTimeUp rejects', async () => {
    const serverNow = '2026-12-04T12:00:00.000Z';
    const deadlineAt = '2026-12-04T12:00:02.000Z';
    vi.setSystemTime(new Date('2026-12-04T12:00:00.000Z'));

    const onTimeUp = vi
      .fn()
      .mockRejectedValueOnce(new Error('Network error'))
      .mockResolvedValueOnce(undefined);

    render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <QueryClientProvider client={new QueryClient()}>
          <ExamBar
            attemptId="a-1"
            items={items}
            currentPosition={0}
            serverNow={serverNow}
            deadlineAt={deadlineAt}
            onSelectPosition={vi.fn()}
            onTimeUp={onTimeUp}
          />
        </QueryClientProvider>
      </NextIntlClientProvider>,
    );

    await act(async () => {
      vi.advanceTimersByTime(2000);
      await Promise.resolve();
    });

    expect(onTimeUp).toHaveBeenCalledTimes(1);
    const retryButton = screen.getByRole('button', { name: uzMessages.common.retry });
    expect(retryButton).toBeInTheDocument();

    await act(async () => {
      vi.advanceTimersByTime(2000);
      await Promise.resolve();
    });
    expect(onTimeUp).toHaveBeenCalledTimes(1);

    await act(async () => {
      fireEvent.click(retryButton);
      await Promise.resolve();
    });

    expect(onTimeUp).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole('button', { name: uzMessages.common.retry })).not.toBeInTheDocument();
  });

  it('switches ExamTimer to warning variant strictly under 300 seconds (04:59)', () => {
    const serverNow = '2026-12-04T12:00:00.000Z';
    const deadlineAt = '2026-12-04T12:05:00.000Z';
    vi.setSystemTime(new Date('2026-12-04T12:00:00.000Z'));

    render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <QueryClientProvider client={new QueryClient()}>
          <ExamBar
            attemptId="a-1"
            items={items}
            currentPosition={0}
            serverNow={serverNow}
            deadlineAt={deadlineAt}
            onSelectPosition={vi.fn()}
          />
        </QueryClientProvider>
      </NextIntlClientProvider>,
    );

    const badgeAtFiveMin = screen.getByLabelText('Qolgan vaqt: 05:00');
    expect(badgeAtFiveMin).toHaveAttribute('data-state', 'neutral');

    act(() => {
      vi.advanceTimersByTime(1000);
    });

    const badgeAtFourFiftyNine = screen.getByLabelText('Qolgan vaqt: 04:59');
    expect(badgeAtFourFiftyNine).toHaveAttribute('data-state', 'warning');
  });
});
