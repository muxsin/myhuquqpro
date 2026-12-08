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
import { StartCourseStageButton } from './index';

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

const createdAttempt: AttemptView = {
  id: '99999999-9999-4999-8999-999999999999',
  kind: 'course_s2',
  mode: 'practice',
  source: null,
  retryOf: null,
  topicId: 'constitution',
  timerMinutes: null,
  status: 'active',
  serverNow: '2026-12-08T08:00:00.000Z',
  startedAt: '2026-12-08T08:00:00.000Z',
  deadlineAt: null,
  finishedAt: null,
  questionCount: 15,
  correctCount: 0,
  percent: null,
  grade: null,
  coinsAwarded: 0,
  xpAwarded: 0,
  items: [],
};

describe('features/start-course-stage', () => {
  beforeEach(() => {
    resetAuthRefreshState();
    pushMock.mockReset();
    toastErrorMock.mockReset();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('creates course_s2 attempt directly via POST /attempts and navigates to /test/[id]', async () => {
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
          <StartCourseStageButton
            kind="course_s2"
            topicId="constitution"
            label={uzMessages.course.startStage2}
          />
        </QueryClientProvider>
      </NextIntlClientProvider>,
    );

    await user.click(screen.getByRole('button', { name: uzMessages.course.startStage2 }));

    await waitFor(() => expect(pushMock).toHaveBeenCalledWith(`/test/${createdAttempt.id}`));
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(JSON.parse(String(init.body))).toEqual({
      kind: 'course_s2',
      topicId: 'constitution',
    });
    expect(client.getQueryData(attemptKeys.detail(createdAttempt.id))).toEqual(createdAttempt);
  });

  it('handles 401, 403 STAGE_LOCKED, 409 PROFILE_NAME_REQUIRED with /profil link, and 429', async () => {
    const user = userEvent.setup();
    let mode: '401' | '403' | '409' | '429' = '401';

    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation((url: string) => {
        if (url.endsWith('/auth/refresh')) {
          return Promise.resolve(new Response(null, { status: 401 }));
        }
        if (mode === '401') {
          return Promise.resolve(
            new Response(JSON.stringify({ error: { code: 'UNAUTHORIZED', message: 'Auth' } }), {
              status: 401,
            }),
          );
        }
        if (mode === '403') {
          return Promise.resolve(
            new Response(JSON.stringify({ error: { code: 'STAGE_LOCKED', message: 'Locked' } }), {
              status: 403,
            }),
          );
        }
        if (mode === '409') {
          return Promise.resolve(
            new Response(
              JSON.stringify({ error: { code: 'PROFILE_NAME_REQUIRED', message: 'Name needed' } }),
              { status: 409 },
            ),
          );
        }
        return Promise.resolve(
          new Response(JSON.stringify({ error: { code: 'RATE_LIMITED', message: 'Wait' } }), {
            status: 429,
          }),
        );
      }),
    );

    const client = new QueryClient();
    render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <QueryClientProvider client={client}>
          <StartCourseStageButton
            kind="course_s3"
            topicId="constitution"
            label={uzMessages.course.startStage3}
          />
        </QueryClientProvider>
      </NextIntlClientProvider>,
    );

    const button = screen.getByRole('button', { name: uzMessages.course.startStage3 });

    await user.click(button);
    await waitFor(() =>
      expect(toastErrorMock).toHaveBeenCalledWith(uzMessages.course.errors.authRequired),
    );

    mode = '403';
    await user.click(button);
    await waitFor(() =>
      expect(toastErrorMock).toHaveBeenCalledWith(uzMessages.course.errors.stage3Locked),
    );

    mode = '409';
    await user.click(button);
    await waitFor(() =>
      expect(toastErrorMock).toHaveBeenCalledWith(uzMessages.course.errors.profileNameRequired),
    );
    expect(screen.getByRole('link', { name: uzMessages.course.goToProfile })).toHaveAttribute(
      'href',
      '/profil',
    );

    mode = '429';
    await user.click(button);
    await waitFor(() =>
      expect(toastErrorMock).toHaveBeenCalledWith(uzMessages.course.errors.rateLimited),
    );
  });
});
