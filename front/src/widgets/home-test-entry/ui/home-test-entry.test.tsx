import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { sessionKeys, type SessionUser } from '@/entities/session';
import type * as I18nModule from '@/shared/i18n';
import uzMessages from '@/shared/i18n/messages/uz.json';
import { HomeTestEntry, type HomeTestEntryProps } from './home-test-entry';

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

function renderEntry(user: SessionUser | null, props?: HomeTestEntryProps) {
  const client = new QueryClient({
    defaultOptions: { queries: { staleTime: Infinity, retry: false } },
  });
  client.setQueryData(sessionKeys.me(), user);

  return render(
    <NextIntlClientProvider locale="uz" messages={uzMessages}>
      <QueryClientProvider client={client}>
        <HomeTestEntry {...props} />
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
}

describe('HomeTestEntry', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    pushMock.mockReset();
  });

  it('defaults timer to 30 and starts demo attempt with selected timerMinutes', async () => {
    const user = userEvent.setup();
    const onTimerChange = vi.fn();
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          id: 'att-1',
          kind: 'demo',
          mode: 'practice',
          source: null,
          retryOf: null,
          topicId: null,
          timerMinutes: 45,
          status: 'active',
          serverNow: '2026-12-09T00:00:00.000Z',
          startedAt: '2026-12-09T00:00:00.000Z',
          deadlineAt: null,
          finishedAt: null,
          questionCount: 25,
          correctCount: 0,
          percent: null,
          grade: null,
          coinsAwarded: 0,
          xpAwarded: 0,
          items: [],
        }),
        { status: 201 },
      ),
    );
    vi.stubGlobal('fetch', fetchMock);

    renderEntry(null, { onTimerChange });

    expect(
      screen.getByRole('heading', { level: 1, name: uzMessages.home.title }),
    ).toBeInTheDocument();
    expect(screen.getByText(uzMessages.home.subtitle)).toBeInTheDocument();

    const timerSelect = screen.getByRole('combobox', { name: uzMessages.practice.timerLabel });
    expect(timerSelect).toHaveTextContent('30 daqiqa');

    await user.click(timerSelect);
    await user.click(screen.getByRole('option', { name: '45 daqiqa' }));
    expect(onTimerChange).toHaveBeenCalledWith(45);

    await user.click(screen.getByRole('button', { name: uzMessages.homeTestEntry.demoButton }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    const body = JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body));
    expect(body).toEqual({ kind: 'demo', timerMinutes: 45 });
  });

  it('opens ProLock with ProOffer when non-PRO user clicks National Exam button', async () => {
    const user = userEvent.setup();
    renderEntry(baseUser);

    await user.click(screen.getByRole('button', { name: uzMessages.homeTestEntry.examButton }));

    expect(await screen.findByText(uzMessages.homeTestEntry.examProReason)).toBeInTheDocument();
    expect(await screen.findByRole('dialog')).toHaveTextContent(uzMessages.pro.dialogTitle);
    expect(screen.getByLabelText(uzMessages.pro.codeLabel)).toBeInTheDocument();
  });

  it('links National Exam button directly to /imtihon for PRO users', () => {
    renderEntry({
      ...baseUser,
      proUntil: '2099-01-01T00:00:00.000Z',
    });

    const examLink = screen.getByRole('link', { name: uzMessages.homeTestEntry.examButton });
    expect(examLink).toHaveAttribute('href', '/imtihon');
  });
});
