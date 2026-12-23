import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { attemptKeys, type AttemptView } from '@/entities/attempt';
import { certificateKeys } from '@/entities/certificate';
import { duelKeys, type DuelViewResponse } from '@/entities/duel';
import { resetAuthRefreshState } from '@/shared/api';
import type * as I18nModule from '@/shared/i18n';
import uzMessages from '@/shared/i18n/messages/uz.json';
import { ResultView } from './index';

const { pushMock, replaceMock, toastErrorMock } = vi.hoisted(() => ({
  pushMock: vi.fn(),
  replaceMock: vi.fn(),
  toastErrorMock: vi.fn(),
}));

vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: toastErrorMock,
  },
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
    toastErrorMock.mockReset();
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
    const retryCall = (fetchMock.mock.calls as [string, RequestInit | undefined][]).find(
      ([, init]) => init?.method === 'POST',
    );
    expect(JSON.parse(String(retryCall?.[1]?.body))).toEqual({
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

  it('shows Imtihon natijasi, section badges, exam retryOf, and handles 403 PRO_REQUIRED', async () => {
    const user = userEvent.setup();
    const examResult: AttemptView = {
      ...finishedAttempt,
      id: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
      kind: 'exam',
      mode: 'exam',
      topicId: null,
      timerMinutes: 90,
      percent: 80,
      grade: 'A',
      items: [
        {
          ...finishedAttempt.items[0]!,
          section: 'y1',
        },
        {
          ...finishedAttempt.items[0]!,
          position: 32,
          questionId: 'q-y2',
          section: 'y2',
          scenarioText: { uz: 'Vaziyat matni' },
        },
      ],
    };

    const retryAttempt: AttemptView = {
      ...examResult,
      id: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
      status: 'active',
      retryOf: examResult.id,
    };

    let shouldFailPro = false;
    const fetchMock = vi.fn().mockImplementation(() => {
      if (shouldFailPro) {
        return Promise.resolve(
          new Response(JSON.stringify({ error: { code: 'PRO_REQUIRED', message: 'PRO ended' } }), {
            status: 403,
          }),
        );
      }
      return Promise.resolve(new Response(JSON.stringify(retryAttempt), { status: 201 }));
    });
    vi.stubGlobal('fetch', fetchMock);

    const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
    client.setQueryData(attemptKeys.detail(examResult.id), examResult);

    render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <QueryClientProvider client={client}>
          <ResultView attemptId={examResult.id} />
        </QueryClientProvider>
      </NextIntlClientProvider>,
    );

    expect(
      screen.getByRole('heading', { level: 1, name: uzMessages.practice.examResultTitle }),
    ).toBeInTheDocument();
    expect(screen.getByText(uzMessages.practice.examSections.y1)).toBeInTheDocument();
    expect(screen.getByText(uzMessages.practice.examSections.y2)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: uzMessages.practice.retryButton }));
    await waitFor(() => expect(pushMock).toHaveBeenCalledWith(`/test/${retryAttempt.id}`));

    const retryCall = (fetchMock.mock.calls as [string, RequestInit | undefined][]).find(
      ([, init]) => init?.method === 'POST',
    );
    expect(JSON.parse(String(retryCall?.[1]?.body))).toEqual({
      kind: 'exam',
      retryOf: examResult.id,
    });

    shouldFailPro = true;
    await user.click(screen.getByRole('button', { name: uzMessages.practice.retryButton }));
    await waitFor(() =>
      expect(toastErrorMock).toHaveBeenCalledWith(uzMessages.practice.errors.proRequired),
    );
  });

  it('shows certificate block and back-to-course link on course_s3 >= 90', () => {
    const courseS3Result: AttemptView = {
      ...finishedAttempt,
      id: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
      kind: 'course_s3',
      mode: 'exam',
      topicId: 'constitution',
      timerMinutes: 12,
      questionCount: 20,
      correctCount: 18,
      percent: 90,
      grade: 'A+',
      certificateCode: 'MHP-2345-ABCD',
    };

    const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
    client.setQueryData(attemptKeys.detail(courseS3Result.id), courseS3Result);
    client.setQueryData(certificateKeys.mine(), {
      items: [
        {
          id: 'cert-1',
          publicCode: 'MHP-2345-ABCD',
          topicId: 'constitution',
          topicName: { uz: 'Konstitutsiyaviy huquq' },
          attemptId: courseS3Result.id,
          holderName: 'Ali Valiyev',
          percent: 90,
          grade: 'A+',
          issuedAt: '2026-12-08T10:00:00.000Z',
        },
      ],
    });

    render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <QueryClientProvider client={client}>
          <ResultView attemptId={courseS3Result.id} />
        </QueryClientProvider>
      </NextIntlClientProvider>,
    );

    expect(
      screen.getByRole('link', { name: uzMessages.testsViews.result.backToCourse }),
    ).toHaveAttribute('href', '/kurs/constitution');
    expect(
      screen.getByText(uzMessages.testsViews.result.certificateIssuedTitle),
    ).toBeInTheDocument();
    expect(screen.getByText('MHP-2345-ABCD')).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: uzMessages.testsViews.result.viewCertificate }),
    ).toHaveAttribute('href', '/sertifikat/MHP-2345-ABCD');
    expect(
      screen.getByRole('button', { name: uzMessages.certificate.downloadPng }),
    ).toBeInTheDocument();
  });

  it('links back to /legal-english when attempt kind is legal_en', () => {
    const legalEnResult: AttemptView = {
      ...finishedAttempt,
      id: 'ffffffff-ffff-4fff-8fff-ffffffffffff',
      kind: 'legal_en',
      mode: 'practice',
      topicId: null,
      timerMinutes: null,
      questionCount: 15,
      correctCount: 12,
      percent: 80,
      grade: 'A',
    };

    const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
    client.setQueryData(attemptKeys.detail(legalEnResult.id), legalEnResult);

    render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <QueryClientProvider client={client}>
          <ResultView attemptId={legalEnResult.id} />
        </QueryClientProvider>
      </NextIntlClientProvider>,
    );

    expect(
      screen.getByRole('link', { name: uzMessages.testsViews.result.backToLegalEnglish }),
    ).toHaveAttribute('href', '/legal-english');
  });

  it('shows ShareDuelBox on top, no retry button, and back to /duel for waiting creator', () => {
    const duelAttempt: AttemptView = {
      ...finishedAttempt,
      id: '12121212-1212-4121-8121-121212121212',
      kind: 'duel',
      mode: 'exam',
      topicId: null,
      timerMinutes: 0,
      questionCount: 25,
      correctCount: 20,
      percent: 80,
      grade: 'A',
      duel: { slug: 'Abc1234567' },
    };
    const waitingDuel: DuelViewResponse = {
      slug: 'Abc1234567',
      mode: 'link',
      status: 'waiting',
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
      ],
      me: {
        seat: 1,
        attemptId: duelAttempt.id,
      },
    };

    const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
    client.setQueryData(attemptKeys.detail(duelAttempt.id), duelAttempt);
    client.setQueryData(duelKeys.detail('Abc1234567'), waitingDuel);

    render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <QueryClientProvider client={client}>
          <ResultView attemptId={duelAttempt.id} />
        </QueryClientProvider>
      </NextIntlClientProvider>,
    );

    expect(
      screen.getByRole('link', { name: uzMessages.testsViews.result.backToDuel }),
    ).toHaveAttribute('href', '/duel');
    expect(screen.getByLabelText(uzMessages.duel.shareLinkLabel)).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: uzMessages.practice.retryButton }),
    ).not.toBeInTheDocument();
  });

  it('shows DuelResult comparison with (Siz) on top when duel is finished', () => {
    const duelAttempt: AttemptView = {
      ...finishedAttempt,
      id: '34343434-3434-4343-8343-343434343434',
      kind: 'duel',
      mode: 'exam',
      topicId: null,
      timerMinutes: 0,
      questionCount: 25,
      correctCount: 22,
      percent: 88,
      grade: 'A',
      duel: { slug: 'Abc1234567' },
    };
    const finishedDuel: DuelViewResponse = {
      slug: 'Abc1234567',
      mode: 'link',
      status: 'finished',
      questionCount: 25,
      expiresAt: '2026-12-15T12:00:00.000Z',
      finishedAt: '2026-12-08T12:00:00.000Z',
      seats: [
        {
          seat: 1,
          name: 'Ali',
          finished: true,
          correctCount: 20,
          durationMs: 300_000,
          result: 'lose',
        },
        {
          seat: 2,
          name: 'Vali',
          finished: true,
          correctCount: 22,
          durationMs: 280_000,
          result: 'win',
        },
      ],
      me: {
        seat: 2,
        attemptId: duelAttempt.id,
      },
    };

    const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
    client.setQueryData(attemptKeys.detail(duelAttempt.id), duelAttempt);
    client.setQueryData(duelKeys.detail('Abc1234567'), finishedDuel);

    render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <QueryClientProvider client={client}>
          <ResultView attemptId={duelAttempt.id} />
        </QueryClientProvider>
      </NextIntlClientProvider>,
    );

    expect(
      screen.getByRole('heading', { level: 3, name: uzMessages.duel.outcomeWinTitle }),
    ).toBeInTheDocument();
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(screen.getByText('Vali (Siz)')).toBeInTheDocument();
    expect(screen.getByText('20 / 25')).toBeInTheDocument();
    expect(screen.getAllByText('22 / 25')).toHaveLength(2);
    expect(
      screen.queryByRole('button', { name: uzMessages.practice.retryButton }),
    ).not.toBeInTheDocument();
  });
});
