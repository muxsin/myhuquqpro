import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { attemptKeys, type AttemptView } from '@/entities/attempt';
import { resetAuthRefreshState } from '@/shared/api';
import type * as I18nModule from '@/shared/i18n';
import uzMessages from '@/shared/i18n/messages/uz.json';
import { StartAttemptForm } from './index';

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
  };
});

const createdAttempt: AttemptView = {
  id: '22222222-2222-4222-8222-222222222222',
  kind: 'practice',
  mode: 'practice',
  source: null,
  retryOf: null,
  topicId: 'constitution',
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
  items: [],
};

describe('features/start-attempt', () => {
  beforeEach(() => {
    resetAuthRefreshState();
    pushMock.mockReset();
    toastErrorMock.mockReset();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('selects timer, posts /attempts, caches attempt, and navigates to /test/[id]', async () => {
    const user = userEvent.setup();
    const fetchMock = vi
      .fn()
      .mockImplementation(() =>
        Promise.resolve(new Response(JSON.stringify(createdAttempt), { status: 201 })),
      );
    vi.stubGlobal('fetch', fetchMock);

    const client = new QueryClient();
    render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <QueryClientProvider client={client}>
          <StartAttemptForm kind="practice" topicId="constitution" />
        </QueryClientProvider>
      </NextIntlClientProvider>,
    );

    await user.click(screen.getByLabelText(uzMessages.practice.timerLabel));
    await user.click(await screen.findByRole('option', { name: '45 daqiqa' }));
    await user.click(screen.getByRole('button', { name: uzMessages.practice.startButton }));

    await waitFor(() =>
      expect(pushMock).toHaveBeenCalledWith('/test/22222222-2222-4222-8222-222222222222'),
    );
    expect(client.getQueryData(attemptKeys.detail(createdAttempt.id))).toEqual(createdAttempt);

    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(JSON.parse(String(init.body))).toEqual({
      kind: 'practice',
      topicId: 'constitution',
      timerMinutes: 45,
    });
  });

  it('shows translated error toast on 429 rate limit', async () => {
    const user = userEvent.setup();
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation(() =>
        Promise.resolve(
          new Response(JSON.stringify({ error: { code: 'RATE_LIMITED', message: 'Slow' } }), {
            status: 429,
          }),
        ),
      ),
    );

    render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <QueryClientProvider client={new QueryClient()}>
          <StartAttemptForm kind="demo" showTimerSelect={false} />
        </QueryClientProvider>
      </NextIntlClientProvider>,
    );

    await user.click(screen.getByRole('button', { name: uzMessages.practice.startButton }));
    await waitFor(() =>
      expect(toastErrorMock).toHaveBeenCalledWith(uzMessages.practice.errors.rateLimited),
    );
  });

  it('shows translated PRO_REQUIRED error toast on 403', async () => {
    const user = userEvent.setup();
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation(() =>
        Promise.resolve(
          new Response(JSON.stringify({ error: { code: 'PRO_REQUIRED', message: 'PRO needed' } }), {
            status: 403,
          }),
        ),
      ),
    );

    render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <QueryClientProvider client={new QueryClient()}>
          <StartAttemptForm kind="exam" showTimerSelect={false} />
        </QueryClientProvider>
      </NextIntlClientProvider>,
    );

    await user.click(screen.getByRole('button', { name: uzMessages.practice.startButton }));
    await waitFor(() =>
      expect(toastErrorMock).toHaveBeenCalledWith(uzMessages.practice.errors.proRequired),
    );
  });

  it('guards against double-click start while request is in flight', async () => {
    let resolveResponse!: (value: Response) => void;
    const pendingFetch = new Promise<Response>((resolve) => {
      resolveResponse = resolve;
    });
    const fetchMock = vi.fn().mockImplementation(() => pendingFetch);
    vi.stubGlobal('fetch', fetchMock);

    render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <QueryClientProvider client={new QueryClient()}>
          <StartAttemptForm kind="exam" showTimerSelect={false} />
        </QueryClientProvider>
      </NextIntlClientProvider>,
    );

    const startButton = screen.getByRole('button', { name: uzMessages.practice.startButton });
    fireEvent.click(startButton);
    fireEvent.click(startButton);

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));

    resolveResponse(new Response(JSON.stringify(createdAttempt), { status: 201 }));
    await waitFor(() => expect(pushMock).toHaveBeenCalledWith(`/test/${createdAttempt.id}`));
  });
});
