import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, describe, expect, it, vi } from 'vitest';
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
  afterEach(() => {
    vi.unstubAllGlobals();
  });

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

  it('omits timerMinutes when retrying course_s2 or course_s3 attempts', async () => {
    const user = userEvent.setup();
    const courseAttempt: AttemptView = {
      ...finishedAttempt,
      id: '88888888-8888-4888-8888-888888888888',
      kind: 'course_s3',
      topicId: 'constitution',
      timerMinutes: 12,
      topicBreakdown: [],
    };
    const fetchMock = vi.fn().mockImplementation(() =>
      Promise.resolve(
        new Response(
          JSON.stringify({
            ...courseAttempt,
            id: '99999999-9999-4999-8999-999999999999',
            status: 'active',
          }),
          { status: 201 },
        ),
      ),
    );
    vi.stubGlobal('fetch', fetchMock);

    render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <QueryClientProvider client={new QueryClient()}>
          <ResultSummary attempt={courseAttempt} />
        </QueryClientProvider>
      </NextIntlClientProvider>,
    );

    await user.click(screen.getByRole('button', { name: uzMessages.practice.retryButton }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledOnce());

    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(JSON.parse(String(init.body))).toEqual({
      kind: 'course_s3',
      topicId: 'constitution',
      retryOf: courseAttempt.id,
    });
  });

  it('omits timerMinutes when retrying legal_en attempts', async () => {
    const user = userEvent.setup();
    const legalEnAttempt: AttemptView = {
      ...finishedAttempt,
      id: '11111111-1111-4111-8111-111111111111',
      kind: 'legal_en',
      mode: 'practice',
      topicId: null,
      timerMinutes: 15,
      topicBreakdown: [],
    };
    const fetchMock = vi.fn().mockImplementation(() =>
      Promise.resolve(
        new Response(
          JSON.stringify({
            ...legalEnAttempt,
            id: '22222222-2222-4222-8222-222222222222',
            status: 'active',
          }),
          { status: 201 },
        ),
      ),
    );
    vi.stubGlobal('fetch', fetchMock);

    render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <QueryClientProvider client={new QueryClient()}>
          <ResultSummary attempt={legalEnAttempt} />
        </QueryClientProvider>
      </NextIntlClientProvider>,
    );

    await user.click(screen.getByRole('button', { name: uzMessages.practice.retryButton }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledOnce());

    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(JSON.parse(String(init.body))).toEqual({
      kind: 'legal_en',
      retryOf: legalEnAttempt.id,
    });
  });

  it('does not render retry button when attempt kind is duel', () => {
    render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <QueryClientProvider client={new QueryClient()}>
          <ResultSummary
            attempt={{
              ...finishedAttempt,
              kind: 'duel',
              mode: 'exam',
              topicId: null,
              timerMinutes: 0,
              questionCount: 25,
              correctCount: 20,
              topicBreakdown: [],
            }}
          />
        </QueryClientProvider>
      </NextIntlClientProvider>,
    );

    expect(
      screen.queryByRole('button', { name: uzMessages.practice.retryButton }),
    ).not.toBeInTheDocument();
  });
});
