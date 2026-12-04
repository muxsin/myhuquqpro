import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { attemptKeys, type AttemptView } from '@/entities/attempt';
import { resetAuthRefreshState } from '@/shared/api';
import type * as I18nModule from '@/shared/i18n';
import uzMessages from '@/shared/i18n/messages/uz.json';
import { ResultView } from './index';

const { pushMock, replaceMock } = vi.hoisted(() => ({
  pushMock: vi.fn(),
  replaceMock: vi.fn(),
}));

vi.mock('@/shared/i18n', async () => {
  const actual = await vi.importActual<typeof I18nModule>('@/shared/i18n');
  return {
    ...actual,
    useRouter: () => ({ push: pushMock, replace: replaceMock }),
    Link: ({ href, children, ...props }: { href: string; children: ReactNode }) => (
      <a href={href} {...props}>
        {children}
      </a>
    ),
  };
});

const finishedAttempt: AttemptView = {
  id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  kind: 'practice',
  mode: 'practice',
  source: null,
  retryOf: null,
  topicId: 'constitution',
  timerMinutes: 45,
  status: 'finished',
  serverNow: '2026-12-04T12:20:00.000Z',
  startedAt: '2026-12-04T12:00:00.000Z',
  deadlineAt: '2026-12-04T12:45:00.000Z',
  finishedAt: '2026-12-04T12:20:00.000Z',
  questionCount: 2,
  correctCount: 1,
  percent: 50,
  grade: 'C+',
  coinsAwarded: 10,
  xpAwarded: 10,
  items: [
    {
      position: 0,
      questionId: 'q-1',
      topicId: 'constitution',
      topicName: { uz: 'Konstitutsiya' },
      type: 'mcq',
      section: null,
      scenarioText: null,
      text: { uz: 'Savol 1' },
      options: [{ uz: 'A' }, { uz: 'B' }, { uz: 'C' }, { uz: 'D' }],
      answer: { selectedIndex: 1 },
      flagged: false,
      answeredAt: '2026-12-04T12:05:00.000Z',
      isCorrect: false,
      correctIndex: 0,
      explanation: { uz: 'Izoh 1' },
    },
  ],
};

describe('views/result', () => {
  beforeEach(() => {
    resetAuthRefreshState();
    pushMock.mockReset();
    replaceMock.mockReset();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('renders ResultSummary, AttemptReview, and preserves retryOf fields on Retry', async () => {
    const user = userEvent.setup();
    const retryAttempt: AttemptView = {
      ...finishedAttempt,
      id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
      status: 'active',
      retryOf: finishedAttempt.id,
    };
    const fetchMock = vi
      .fn()
      .mockImplementation(() =>
        Promise.resolve(new Response(JSON.stringify(retryAttempt), { status: 201 })),
      );
    vi.stubGlobal('fetch', fetchMock);

    const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
    client.setQueryData(attemptKeys.detail(finishedAttempt.id), finishedAttempt);

    render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <QueryClientProvider client={client}>
          <ResultView attemptId={finishedAttempt.id} />
        </QueryClientProvider>
      </NextIntlClientProvider>,
    );

    expect(screen.getByText('50%')).toBeInTheDocument();
    expect(screen.getByText('Baho: C+')).toBeInTheDocument();
    expect(screen.getByText('Savol 1')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: uzMessages.practice.retryButton }));

    await waitFor(() => expect(pushMock).toHaveBeenCalledWith(`/test/${retryAttempt.id}`));
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(JSON.parse(String(init.body))).toEqual({
      kind: 'practice',
      topicId: 'constitution',
      timerMinutes: 45,
      retryOf: finishedAttempt.id,
    });
  });

  it('redirects active attempts back to /test/[attemptId]', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
    client.setQueryData(attemptKeys.detail(finishedAttempt.id), {
      ...finishedAttempt,
      status: 'active',
    });

    render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <QueryClientProvider client={client}>
          <ResultView attemptId={finishedAttempt.id} />
        </QueryClientProvider>
      </NextIntlClientProvider>,
    );

    await waitFor(() => expect(replaceMock).toHaveBeenCalledWith(`/test/${finishedAttempt.id}`));
  });
});
