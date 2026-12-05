import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { describe, expect, it, vi } from 'vitest';
import type { AttemptView } from '@/entities/attempt';
import type * as I18nModule from '@/shared/i18n';
import uzMessages from '@/shared/i18n/messages/uz.json';
import { ResultSummary } from './index';

vi.mock('@/shared/i18n', async () => {
  const actual = await vi.importActual<typeof I18nModule>('@/shared/i18n');
  return {
    ...actual,
    useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  };
});

const finishedAttempt: AttemptView = {
  id: '77777777-7777-4777-8777-777777777777',
  kind: 'exam',
  mode: 'exam',
  source: null,
  retryOf: null,
  topicId: null,
  timerMinutes: 90,
  status: 'finished',
  serverNow: '2026-12-04T12:45:00.000Z',
  startedAt: '2026-12-04T12:00:00.000Z',
  deadlineAt: '2026-12-04T13:30:00.000Z',
  finishedAt: '2026-12-04T12:45:00.000Z',
  questionCount: 45,
  correctCount: 36,
  percent: 80,
  grade: 'A',
  coinsAwarded: 1240,
  xpAwarded: 1260,
  items: [],
  topicBreakdown: [
    {
      topicId: 't1',
      topicName: { uz: 'Konstitutsiya' },
      correctCount: 8,
      totalCount: 10,
      percent: 80,
    },
    {
      topicId: 't2',
      topicName: { uz: 'Fuqarolik huquqi' },
      correctCount: 5,
      totalCount: 10,
      percent: 50,
    },
    {
      topicId: 't3',
      topicName: { uz: 'Jinoyat huquqi' },
      correctCount: 3,
      totalCount: 10,
      percent: 30,
    },
  ],
};

describe('widgets/result-summary', () => {
  it('renders score ring, grade, coins/XP, topic breakdown bars, and retry button', () => {
    render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <QueryClientProvider client={new QueryClient()}>
          <ResultSummary attempt={finishedAttempt} />
        </QueryClientProvider>
      </NextIntlClientProvider>,
    );

    expect(screen.getByText(uzMessages.practice.examResultTitle)).toBeInTheDocument();
    expect(screen.getByText('80%')).toBeInTheDocument();
    expect(screen.getByText('36 / 45')).toBeInTheDocument();
    expect(screen.getByText('Baho: A')).toBeInTheDocument();
    expect(screen.getByText('1 240')).toBeInTheDocument();
    expect(screen.getByText('+1 260 XP')).toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: 'Konstitutsiya' })).toHaveAttribute(
      'aria-valuenow',
      '80',
    );
    expect(screen.getByRole('progressbar', { name: 'Fuqarolik huquqi' })).toHaveAttribute(
      'aria-valuenow',
      '50',
    );
    expect(screen.getByRole('progressbar', { name: 'Jinoyat huquqi' })).toHaveAttribute(
      'aria-valuenow',
      '30',
    );
    expect(
      screen.getByRole('button', { name: uzMessages.practice.retryButton }),
    ).toBeInTheDocument();
  });

  it('renders localized Tayyor emas label when grade is not_ready', () => {
    render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <QueryClientProvider client={new QueryClient()}>
          <ResultSummary
            attempt={{
              ...finishedAttempt,
              correctCount: 10,
              percent: 22,
              grade: 'not_ready',
              topicBreakdown: [],
            }}
          />
        </QueryClientProvider>
      </NextIntlClientProvider>,
    );

    expect(screen.getByText('Baho: Tayyor emas')).toBeInTheDocument();
  });
});
