import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { attemptKeys, type AttemptItemView, type AttemptView } from '@/entities/attempt';
import { sessionKeys } from '@/entities/session';
import { resetAuthRefreshState } from '@/shared/api';
import type * as I18nModule from '@/shared/i18n';
import uzMessages from '@/shared/i18n/messages/uz.json';
import { QuestionCard } from './index';

vi.mock('@/shared/i18n', async () => {
  const actual = await vi.importActual<typeof I18nModule>('@/shared/i18n');
  return {
    ...actual,
    Link: ({ href, children, ...props }: { href: string; children: ReactNode }) => (
      <a href={href} {...props}>
        {children}
      </a>
    ),
  };
});

const mcqItem: AttemptItemView = {
  position: 0,
  questionId: 'q-1',
  topicId: 'constitution',
  topicName: { uz: 'Konstitutsiya' },
  type: 'mcq',
  section: null,
  scenarioText: { uz: 'Vaziyat matni' },
  text: { uz: 'Asosiy qonun qachon qabul qilingan?' },
  options: [{ uz: '1991-yil' }, { uz: '1992-yil' }, { uz: '1993-yil' }, { uz: '1994-yil' }],
  answer: null,
  flagged: false,
  answeredAt: null,
};

const baseAttempt: AttemptView = {
  id: '66666666-6666-4666-8666-666666666666',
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
  items: [mcqItem],
};

describe('widgets/question-card', () => {
  beforeEach(() => {
    resetAuthRefreshState();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('renders MCQ options, shows network retry on offline error, and renders practice explanation', async () => {
    const user = userEvent.setup();
    let shouldFail = true;
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation(() => {
        if (shouldFail) {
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
              explanation: { uz: '1992-yil 8-dekabrda qabul qilingan.' },
            }),
            { status: 200 },
          ),
        );
      }),
    );

    const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
    client.setQueryData(sessionKeys.me(), null);
    client.setQueryData(attemptKeys.detail(baseAttempt.id), baseAttempt);

    const { rerender } = render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <QueryClientProvider client={client}>
          <QuestionCard attemptId={baseAttempt.id} mode="practice" item={mcqItem} totalCount={2} />
        </QueryClientProvider>
      </NextIntlClientProvider>,
    );

    expect(screen.getByText('Konstitutsiya')).toBeInTheDocument();
    expect(screen.getByText('1 / 2')).toBeInTheDocument();
    expect(screen.getByText('Vaziyat matni')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /1992-yil/ }));
    expect(await screen.findByText(uzMessages.practice.errors.networkAnswer)).toBeInTheDocument();

    shouldFail = false;
    await user.click(screen.getByRole('button', { name: uzMessages.common.retry }));

    await waitFor(() =>
      expect(
        client.getQueryData<AttemptView>(attemptKeys.detail(baseAttempt.id))?.items[0]?.isCorrect,
      ).toBe(true),
    );

    const updatedItem = client.getQueryData<AttemptView>(attemptKeys.detail(baseAttempt.id))
      ?.items[0];
    if (updatedItem) {
      rerender(
        <NextIntlClientProvider locale="uz" messages={uzMessages}>
          <QueryClientProvider client={client}>
            <QuestionCard
              attemptId={baseAttempt.id}
              mode="practice"
              item={updatedItem}
              totalCount={2}
            />
          </QueryClientProvider>
        </NextIntlClientProvider>,
      );
    }

    expect(screen.getByText('1992-yil 8-dekabrda qabul qilingan.')).toBeInTheDocument();
  });

  it('submits open text question answer', async () => {
    const user = userEvent.setup();
    const fetchMock = vi
      .fn()
      .mockImplementation(() =>
        Promise.resolve(
          new Response(
            JSON.stringify({ saved: true, position: 1, answeredAt: '2026-12-04T12:02:00.000Z' }),
            { status: 200 },
          ),
        ),
      );
    vi.stubGlobal('fetch', fetchMock);

    const openItem: AttemptItemView = {
      position: 1,
      questionId: 'q-open',
      topicId: null,
      topicName: null,
      type: 'open',
      section: 'S2',
      scenarioText: null,
      text: { uz: 'Atamani yozing' },
      options: null,
      answer: null,
      flagged: false,
      answeredAt: null,
    };

    const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
    client.setQueryData(sessionKeys.me(), null);
    client.setQueryData(attemptKeys.detail(baseAttempt.id), {
      ...baseAttempt,
      mode: 'exam',
      items: [openItem],
    });

    render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <QueryClientProvider client={client}>
          <QuestionCard attemptId={baseAttempt.id} mode="exam" item={openItem} totalCount={2} />
        </QueryClientProvider>
      </NextIntlClientProvider>,
    );

    await user.type(screen.getByLabelText(uzMessages.practice.openPlaceholder), 'Sudya');
    await user.click(screen.getByRole('button', { name: uzMessages.practice.openSubmit }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledOnce());
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(JSON.parse(String(init.body))).toEqual({ position: 1, answer: { text: 'Sudya' } });
  });

  it('hides CardFooter Prev/Next below md breakpoint so mobile uses QuizView sticky bar', () => {
    const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
    client.setQueryData(sessionKeys.me(), null);
    client.setQueryData(attemptKeys.detail(baseAttempt.id), baseAttempt);

    render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <QueryClientProvider client={client}>
          <QuestionCard
            attemptId={baseAttempt.id}
            mode="practice"
            item={mcqItem}
            totalCount={2}
            hasPrev={false}
            hasNext={true}
            onPrev={vi.fn()}
            onNext={vi.fn()}
          />
        </QueryClientProvider>
      </NextIntlClientProvider>,
    );

    const nextButton = screen.getByRole('button', { name: uzMessages.practice.nextQuestion });
    expect(nextButton.parentElement).toHaveClass('hidden', 'md:flex');
  });

  it('supports selecting, changing, and clearing Y-2 MCQ options in exam mode with scenario box', async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn().mockImplementation((_url: string, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body)) as { answer: unknown };
      return Promise.resolve(
        new Response(
          JSON.stringify({
            saved: true,
            position: 0,
            answeredAt: body.answer === null ? null : '2026-12-04T12:02:00.000Z',
          }),
          { status: 200 },
        ),
      );
    });
    vi.stubGlobal('fetch', fetchMock);

    const y2Item: AttemptItemView = {
      ...mcqItem,
      section: 'y2',
      scenarioText: { uz: 'Fuqaro shartnoma tuzdi.' },
    };

    const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
    client.setQueryData(sessionKeys.me(), null);
    client.setQueryData(attemptKeys.detail(baseAttempt.id), {
      ...baseAttempt,
      kind: 'exam',
      mode: 'exam',
      items: [y2Item],
    });

    function Wrapper() {
      const cached = client.getQueryData<AttemptView>(attemptKeys.detail(baseAttempt.id));
      const item = cached?.items[0] ?? y2Item;
      return (
        <NextIntlClientProvider locale="uz" messages={uzMessages}>
          <QueryClientProvider client={client}>
            <QuestionCard attemptId={baseAttempt.id} mode="exam" item={item} totalCount={45} />
          </QueryClientProvider>
        </NextIntlClientProvider>
      );
    }

    const { rerender } = render(<Wrapper />);

    expect(screen.getByText(uzMessages.practice.examSections.y2)).toBeInTheDocument();
    expect(screen.getByText(uzMessages.practice.scenarioTitle)).toBeInTheDocument();
    expect(screen.getByText('Fuqaro shartnoma tuzdi.')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /1992-yil/ }));
    await waitFor(() =>
      expect(
        client.getQueryData<AttemptView>(attemptKeys.detail(baseAttempt.id))?.items[0]?.answer,
      ).toEqual({ selectedIndex: 1 }),
    );
    rerender(<Wrapper />);

    expect(screen.getByRole('button', { name: /1992-yil/ })).toHaveAttribute(
      'data-state',
      'selected',
    );
    expect(screen.queryByText(uzMessages.practice.correctBadge)).not.toBeInTheDocument();
    expect(screen.queryByText(uzMessages.practice.wrongBadge)).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /1993-yil/ }));
    await waitFor(() =>
      expect(
        client.getQueryData<AttemptView>(attemptKeys.detail(baseAttempt.id))?.items[0]?.answer,
      ).toEqual({ selectedIndex: 2 }),
    );
    rerender(<Wrapper />);
    expect(screen.getByRole('button', { name: /1993-yil/ })).toHaveAttribute(
      'data-state',
      'selected',
    );

    await user.click(screen.getByRole('button', { name: /1993-yil/ }));
    await waitFor(() =>
      expect(
        client.getQueryData<AttemptView>(attemptKeys.detail(baseAttempt.id))?.items[0]?.answer,
      ).toBeNull(),
    );
    rerender(<Wrapper />);
    expect(screen.getByRole('button', { name: /1993-yil/ })).toHaveAttribute('data-state', 'idle');
  });

  it('allows updating and clearing an already-saved open answer in exam mode', async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn().mockImplementation((_url: string, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body)) as { answer: unknown };
      return Promise.resolve(
        new Response(
          JSON.stringify({
            saved: true,
            position: 1,
            answeredAt: body.answer === null ? null : '2026-12-04T12:03:00.000Z',
          }),
          { status: 200 },
        ),
      );
    });
    vi.stubGlobal('fetch', fetchMock);

    const savedOpenItem: AttemptItemView = {
      position: 1,
      questionId: 'q-open',
      topicId: null,
      topicName: null,
      type: 'open',
      section: 'open',
      scenarioText: null,
      text: { uz: 'Atamani yozing' },
      options: null,
      answer: { text: 'Sudya' },
      flagged: false,
      answeredAt: '2026-12-04T12:02:00.000Z',
    };

    const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
    client.setQueryData(sessionKeys.me(), null);
    client.setQueryData(attemptKeys.detail(baseAttempt.id), {
      ...baseAttempt,
      kind: 'exam',
      mode: 'exam',
      items: [savedOpenItem],
    });

    function Wrapper() {
      const cached = client.getQueryData<AttemptView>(attemptKeys.detail(baseAttempt.id));
      const item = cached?.items[0] ?? savedOpenItem;
      return (
        <NextIntlClientProvider locale="uz" messages={uzMessages}>
          <QueryClientProvider client={client}>
            <QuestionCard attemptId={baseAttempt.id} mode="exam" item={item} totalCount={45} />
          </QueryClientProvider>
        </NextIntlClientProvider>
      );
    }

    const { rerender } = render(<Wrapper />);

    expect(screen.getByText(uzMessages.practice.examSections.open)).toBeInTheDocument();
    const input = screen.getByLabelText(uzMessages.practice.openPlaceholder);
    await user.clear(input);
    await user.type(input, 'Advokat');
    await user.click(screen.getByRole('button', { name: uzMessages.practice.openUpdate }));

    await waitFor(() =>
      expect(
        client.getQueryData<AttemptView>(attemptKeys.detail(baseAttempt.id))?.items[0]?.answer,
      ).toEqual({ text: 'Advokat' }),
    );
    rerender(<Wrapper />);

    await user.click(screen.getByRole('button', { name: uzMessages.practice.clearAnswer }));
    await waitFor(() =>
      expect(
        client.getQueryData<AttemptView>(attemptKeys.detail(baseAttempt.id))?.items[0]?.answer,
      ).toBeNull(),
    );
  });
});
