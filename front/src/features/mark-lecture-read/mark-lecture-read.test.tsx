import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { courseKeys, type CourseWorkspaceResponse } from '@/entities/course-progress';
import { resetAuthRefreshState } from '@/shared/api';
import uzMessages from '@/shared/i18n/messages/uz.json';
import { MarkLectureReadButton } from './index';

const { toastSuccessMock, toastErrorMock } = vi.hoisted(() => ({
  toastSuccessMock: vi.fn(),
  toastErrorMock: vi.fn(),
}));

vi.mock('sonner', () => ({
  toast: {
    success: toastSuccessMock,
    error: toastErrorMock,
  },
}));

const initialWorkspace: CourseWorkspaceResponse = {
  topic: {
    id: 'constitution',
    sort: 1,
    icon: 'scroll-text',
    name: { uz: 'Konstitutsiya' },
    description: { uz: 'Tavsif' },
  },
  lectures: [],
  progress: {
    readAt: null,
    s2Best: null,
    s2PassedAt: null,
    s3Best: null,
    s3PassedAt: null,
  },
  stages: {
    s1Read: false,
    s2Unlocked: false,
    s2Passed: false,
    s3Unlocked: false,
    s3Passed: false,
  },
  certificateCode: null,
};

describe('features/mark-lecture-read', () => {
  beforeEach(() => {
    resetAuthRefreshState();
    toastSuccessMock.mockReset();
    toastErrorMock.mockReset();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('posts /course/:topicId/read, updates workspace cache, invalidates courseKeys, and shows toast', async () => {
    const user = userEvent.setup();
    const updatedProgress = {
      ...initialWorkspace.progress,
      readAt: '2026-12-08T08:00:00.000Z',
    };
    const fetchMock = vi
      .fn()
      .mockImplementation(() =>
        Promise.resolve(
          new Response(JSON.stringify({ progress: updatedProgress }), { status: 200 }),
        ),
      );
    vi.stubGlobal('fetch', fetchMock);

    const client = new QueryClient();
    client.setQueryData(courseKeys.workspace('constitution'), initialWorkspace);
    const invalidateSpy = vi.spyOn(client, 'invalidateQueries');

    render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <QueryClientProvider client={client}>
          <MarkLectureReadButton topicId="constitution" isRead={false} />
        </QueryClientProvider>
      </NextIntlClientProvider>,
    );

    await user.click(screen.getByRole('button', { name: uzMessages.course.markReadButton }));

    await waitFor(() =>
      expect(toastSuccessMock).toHaveBeenCalledWith(uzMessages.course.readMarkedToast),
    );
    expect(fetchMock).toHaveBeenCalledOnce();
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toContain('/course/constitution/read');
    expect(init.method).toBe('POST');

    const cached = client.getQueryData<CourseWorkspaceResponse>(
      courseKeys.workspace('constitution'),
    );
    expect(cached?.stages.s1Read).toBe(true);
    expect(cached?.stages.s2Unlocked).toBe(true);
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: courseKeys.all });
  });

  it('renders disabled readDone state when already read and shows error toast on 429', async () => {
    const user = userEvent.setup();
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation(() =>
        Promise.resolve(
          new Response(JSON.stringify({ error: { code: 'RATE_LIMITED', message: 'Slow down' } }), {
            status: 429,
          }),
        ),
      ),
    );

    const client = new QueryClient();
    const { rerender } = render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <QueryClientProvider client={client}>
          <MarkLectureReadButton topicId="constitution" isRead={false} />
        </QueryClientProvider>
      </NextIntlClientProvider>,
    );

    await user.click(screen.getByRole('button', { name: uzMessages.course.markReadButton }));
    await waitFor(() =>
      expect(toastErrorMock).toHaveBeenCalledWith(uzMessages.course.errors.rateLimited),
    );

    rerender(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <QueryClientProvider client={client}>
          <MarkLectureReadButton topicId="constitution" isRead />
        </QueryClientProvider>
      </NextIntlClientProvider>,
    );

    const doneButton = screen.getByRole('button', { name: uzMessages.course.readDone });
    expect(doneButton).toHaveAttribute('aria-disabled', 'true');
  });
});
