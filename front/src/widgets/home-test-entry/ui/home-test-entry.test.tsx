import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { sessionKeys, type SessionUser } from '@/entities/session';
import type * as I18nModule from '@/shared/i18n';
import uzMessages from '@/shared/i18n/messages/uz.json';
import { HomeTestEntry } from './home-test-entry';

const { pushMock } = vi.hoisted(() => ({
  pushMock: vi.fn(),
}));

vi.mock('@/shared/i18n', async () => {
  const actual = await vi.importActual<typeof I18nModule>('@/shared/i18n');
  return {
    ...actual,
    useRouter: () => ({ push: pushMock }),
  };
});

const copy = uzMessages.homeTestEntry;

const baseUser: SessionUser = {
  id: 'u-1',
  email: 'ali@example.uz',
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
    icon: 'scale',
    minXp: 0,
    nextMinXp: 200,
    nextLabel: 'Stajyor',
  },
  attemptsCount: 0,
  bestPercent: null,
  bestGrade: null,
};

function renderEntry(user?: SessionUser | null) {
  const client = new QueryClient({
    defaultOptions: { queries: { staleTime: Infinity, retry: false } },
  });
  if (user !== undefined) {
    client.setQueryData(sessionKeys.me(), user);
  }

  return render(
    <NextIntlClientProvider locale="uz" messages={uzMessages}>
      <QueryClientProvider client={client}>
        <HomeTestEntry />
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
}

function withResult(
  percent: number,
  grade: NonNullable<SessionUser['level']>['grade'],
): SessionUser {
  return { ...baseUser, attemptsCount: 1, level: { percent, grade } };
}

const heading = () => screen.getByRole('heading', { level: 1 });

describe('HomeTestEntry', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    pushMock.mockReset();
  });

  it('shows the certificate hero, grade scale and guest note to a new visitor', () => {
    renderEntry(null);

    expect(heading()).toHaveTextContent(copy.title);
    expect(screen.getByText(copy.subtitle)).toBeInTheDocument();
    expect(screen.getByText(copy.guestNote)).not.toHaveClass('invisible');
    expect(screen.getAllByRole('row').map((row) => row.textContent?.replace(/\s+/g, ''))).toEqual([
      'DarajaDTMballi',
      'A+/A93',
      'B+79',
      'B70',
      'C+60',
      'C51',
    ]);
    expect(screen.queryByText(copy.yourGrade)).not.toBeInTheDocument();
  });

  it('starts a 30 minute demo from the primary button', async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn(() => new Promise<Response>(() => undefined));
    vi.stubGlobal('fetch', fetchMock);
    renderEntry(null);

    await user.click(screen.getByRole('button', { name: copy.checkButton }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(JSON.parse(String(init.body))).toEqual({ kind: 'demo', timerMinutes: 30 });
  });

  it('shows the new visitor hero, fully visible, while the session loads', () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => new Promise<Response>(() => undefined)),
    );
    renderEntry();

    expect(heading()).toHaveTextContent(copy.title);
    expect(heading().closest('.invisible')).toBeNull();
    expect(screen.getByRole('button', { name: copy.checkButton })).toBeInTheDocument();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('ignores the all-attempts best grade without a demo or exam level', () => {
    renderEntry({ ...baseUser, bestPercent: 100, bestGrade: 'A+', level: null });

    expect(heading()).toHaveTextContent(copy.title);
    expect(screen.getByRole('button', { name: copy.checkButton })).toBeInTheDocument();
    expect(screen.queryByText(copy.yourGrade)).not.toBeInTheDocument();
  });

  it('shows the best grade, the gap to the next one and marks its row', () => {
    renderEntry(withResult(64, 'B'));

    expect(heading()).toHaveTextContent('Eng yaxshi darajangiz: B');
    expect(screen.getByText('B+ uchun yana 6% kerak.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: copy.recheckButton })).toBeInTheDocument();
    expect(screen.getByRole('row', { current: true })).toHaveTextContent(copy.yourGrade);
    expect(screen.getByRole('row', { current: true })).toHaveTextContent('70');
    expect(screen.queryByText(copy.guestNote)).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: copy.mistakesLink })).toHaveAttribute(
      'href',
      '/profil/xatolar',
    );
  });

  it('keeps the certificate heading and says how much is needed for C when not ready', () => {
    renderEntry(withResult(28, 'not_ready'));

    expect(heading()).toHaveTextContent(copy.title);
    expect(screen.getByText('C darajasi uchun yana 12% kerak.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: copy.recheckButton })).toBeInTheDocument();
    expect(screen.queryByText(copy.yourGrade)).not.toBeInTheDocument();
  });

  it('points to the exam first at the top grade', () => {
    renderEntry({ ...withResult(96, 'A+'), proUntil: '2099-01-01T00:00:00.000Z' });

    expect(screen.getByText(copy.topGradeText)).toBeInTheDocument();
    const exam = screen.getByRole('link', { name: copy.examButton });
    const recheck = screen.getByRole('button', { name: copy.recheckButton });
    expect(exam).toHaveClass('bg-primary');
    expect(recheck).not.toHaveClass('bg-primary');
    expect(exam.compareDocumentPosition(recheck)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });

  it('opens ProLock with ProOffer when a non-PRO user picks the exam', async () => {
    const user = userEvent.setup();
    renderEntry(baseUser);

    await user.click(screen.getByRole('button', { name: copy.examButton }));

    expect(await screen.findByText(copy.examProReason)).toBeInTheDocument();
    expect(await screen.findByRole('dialog')).toHaveTextContent(uzMessages.pro.dialogTitle);
    expect(screen.getByLabelText(uzMessages.pro.codeLabel)).toBeInTheDocument();
  });

  it('links the exam button to /imtihon for PRO users', () => {
    renderEntry({ ...baseUser, proUntil: '2099-01-01T00:00:00.000Z' });

    expect(screen.getByRole('link', { name: copy.examButton })).toHaveAttribute('href', '/imtihon');
  });
});
