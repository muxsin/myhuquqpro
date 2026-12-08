import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { attemptKeys, type AttemptView } from '@/entities/attempt';
import { sessionKeys, type SessionUser } from '@/entities/session';
import { resetAuthRefreshState } from '@/shared/api';
import type * as I18nModule from '@/shared/i18n';
import uzMessages from '@/shared/i18n/messages/uz.json';
import { ExamIntroView } from './index';

const { pushMock, toastErrorMock } = vi.hoisted(() => ({
  pushMock: vi.fn(),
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
    useRouter: () => ({ push: pushMock, replace: vi.fn() }),
    Link: ({ href, children, ...props }: { href: string; children: ReactNode }) => (
      <a href={href} {...props}>
        {children}
      </a>
    ),
  };
});

const freeUser: SessionUser = {
  id: 'u-1',
  email: 'user@example.com',
  name: 'Ali',
  role: 'user',
  isOwner: false,
  locale: 'uz',
  proUntil: null,
  coins: 0,
  xp: 0,
  rank: {
    key: 'talaba',
    label: 'Talaba',
    icon: 'book-open',
    minXp: 0,
    nextMinXp: 100,
    nextLabel: 'Yurist',
  },
  attemptsCount: 0,
  bestPercent: null,
  bestGrade: null,
};

const proUser: SessionUser = {
  ...freeUser,
  proUntil: '2027-01-01T00:00:00.000Z',
};

const activeExamAttempt: AttemptView = {
  id: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
  kind: 'exam',
  mode: 'exam',
  source: null,
  retryOf: null,
  topicId: null,
  timerMinutes: 90,
  status: 'active',
  serverNow: '2026-12-05T10:00:00.000Z',
  startedAt: '2026-12-05T10:00:00.000Z',
  deadlineAt: '2026-12-05T11:30:00.000Z',
  finishedAt: null,
  questionCount: 45,
  correctCount: 0,
  percent: null,
  grade: null,
  coinsAwarded: 0,
  xpAwarded: 0,
  items: [],
};

function renderExamIntro(client: QueryClient) {
  return render(
    <NextIntlClientProvider locale="uz" messages={uzMessages}>
      <QueryClientProvider client={client}>
        <ExamIntroView />
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
}

describe('views/exam-intro', () => {
  beforeEach(() => {
    resetAuthRefreshState();
    pushMock.mockReset();
    toastErrorMock.mockReset();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('shows exam format, grade scale, and Sign in link for guests', () => {
    const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
    client.setQueryData(sessionKeys.me(), null);

    renderExamIntro(client);

    expect(
      screen.getByRole('heading', { level: 1, name: uzMessages.testsViews.examIntro.title }),
    ).toBeInTheDocument();
    expect(screen.getByText('45 ta savol')).toBeInTheDocument();
    expect(screen.getByText('32 ta savol')).toBeInTheDocument();
    expect(screen.getByText('3 ta savol')).toBeInTheDocument();
    expect(screen.getByText('10 ta savol')).toBeInTheDocument();
    expect(screen.getByText('90 daqiqa')).toBeInTheDocument();
    expect(screen.getByText(uzMessages.testsViews.examIntro.grades.aPlus)).toBeInTheDocument();

    expect(
      screen.getByRole('link', { name: uzMessages.testsViews.examIntro.guestAction }),
    ).toHaveAttribute('href', '/kirish');
  });

  it('shows ProLock for signed-in non-PRO user and opens benefits + code redeem dialog', async () => {
    const user = userEvent.setup();
    const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
    client.setQueryData(sessionKeys.me(), freeUser);

    renderExamIntro(client);

    expect(screen.getByText(uzMessages.testsViews.examIntro.proLockReason)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: uzMessages.pro.unlockButton }));
    const dialog = await screen.findByRole('dialog');
    expect(dialog).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: uzMessages.pro.dialogTitle })).toBeInTheDocument();
    expect(screen.getByLabelText(uzMessages.pro.codeLabel)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: uzMessages.pro.activateButton })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /@Nodirbek_Jalilov/ })).toBeInTheDocument();
  });

  it('starts a new exam for PRO user without an active exam', async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn().mockImplementation((url: string, init?: RequestInit) => {
      if (url.endsWith('/attempts') && init?.method === 'POST') {
        return Promise.resolve(new Response(JSON.stringify(activeExamAttempt), { status: 201 }));
      }
      return Promise.resolve(new Response(JSON.stringify({ attempt: null }), { status: 200 }));
    });
    vi.stubGlobal('fetch', fetchMock);

    const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
    client.setQueryData(sessionKeys.me(), proUser);
    client.setQueryData(attemptKeys.active(), { attempt: null });

    renderExamIntro(client);

    await user.click(
      screen.getByRole('button', { name: uzMessages.testsViews.examIntro.startButton }),
    );

    await waitFor(() => expect(pushMock).toHaveBeenCalledWith(`/test/${activeExamAttempt.id}`));
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(JSON.parse(String(init.body))).toEqual({ kind: 'exam' });
  });

  it('shows Resume link and Start new confirm dialog when active exam exists', async () => {
    const user = userEvent.setup();
    const restartedExam: AttemptView = {
      ...activeExamAttempt,
      id: 'ffffffff-ffff-4fff-8fff-ffffffffffff',
    };
    const fetchMock = vi.fn().mockImplementation((url: string, init?: RequestInit) => {
      if (url.endsWith('/attempts') && init?.method === 'POST') {
        return Promise.resolve(new Response(JSON.stringify(restartedExam), { status: 201 }));
      }
      return Promise.resolve(
        new Response(JSON.stringify({ attempt: activeExamAttempt }), { status: 200 }),
      );
    });
    vi.stubGlobal('fetch', fetchMock);

    const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
    client.setQueryData(sessionKeys.me(), proUser);
    client.setQueryData(attemptKeys.active(), { attempt: activeExamAttempt });

    renderExamIntro(client);

    expect(
      screen.getByRole('link', { name: uzMessages.testsViews.examIntro.resumeButton }),
    ).toHaveAttribute('href', `/test/${activeExamAttempt.id}`);

    await user.click(
      screen.getByRole('button', { name: uzMessages.testsViews.examIntro.restartButton }),
    );
    expect(
      await screen.findByText(uzMessages.testsViews.examIntro.restartConfirmDescription),
    ).toBeInTheDocument();

    await user.click(
      screen.getByRole('button', { name: uzMessages.testsViews.examIntro.restartConfirmAction }),
    );

    await waitFor(() => expect(pushMock).toHaveBeenCalledWith(`/test/${restartedExam.id}`));
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(JSON.parse(String(init.body))).toEqual({ kind: 'exam' });
  });

  it('renders loading skeleton while session is loading and error state on failure', async () => {
    const user = userEvent.setup();
    let failSession = true;
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation((url: string) => {
        if (url.endsWith('/auth/me')) {
          if (failSession) {
            return Promise.resolve(new Response(null, { status: 500 }));
          }
          return Promise.resolve(new Response(JSON.stringify(freeUser), { status: 200 }));
        }
        return Promise.resolve(new Response(JSON.stringify({ attempt: null }), { status: 200 }));
      }),
    );

    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    renderExamIntro(client);

    expect(screen.getByRole('status', { name: uzMessages.common.loading })).toBeInTheDocument();
    expect(await screen.findByText(uzMessages.testsViews.examIntro.loadError)).toBeInTheDocument();

    failSession = false;
    await user.click(screen.getByRole('button', { name: uzMessages.common.retry }));
    expect(
      await screen.findByText(uzMessages.testsViews.examIntro.proLockReason),
    ).toBeInTheDocument();
  });
});
