import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { attemptKeys } from '@/entities/attempt';
import { courseKeys, type CourseWorkspaceResponse } from '@/entities/course-progress';
import { sessionKeys, type SessionUser } from '@/entities/session';
import { resetAuthRefreshState } from '@/shared/api';
import type * as I18nModule from '@/shared/i18n';
import uzMessages from '@/shared/i18n/messages/uz.json';
import { CourseWorkspaceView } from './index';

vi.mock('@/shared/i18n', async () => {
  const actual = await vi.importActual<typeof I18nModule>('@/shared/i18n');
  return {
    ...actual,
    useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
    Link: ({ href, children, ...props }: { href: string; children: ReactNode }) => (
      <a href={href} {...props}>
        {children}
      </a>
    ),
  };
});

const sampleWorkspace: CourseWorkspaceResponse = {
  topic: {
    id: 'constitution',
    sort: 1,
    icon: 'scroll-text',
    name: { uz: 'Konstitutsiyaviy huquq' },
    description: { uz: 'Asosiy qonun asoslari' },
  },
  lectures: [
    {
      id: 'lec-1',
      position: 0,
      heading: { uz: '1-qism. Kirish' },
      body: { uz: 'Konstitutsiya davlatning asosiy qonunidir.' },
    },
  ],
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

describe('views/course-workspace', () => {
  beforeEach(() => {
    resetAuthRefreshState();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('renders 404 empty state for unknown topics and generic error state on 500', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation(() =>
        Promise.resolve(
          new Response(JSON.stringify({ error: { code: 'NOT_FOUND', message: 'Missing' } }), {
            status: 404,
          }),
        ),
      ),
    );

    const notFoundClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const { unmount } = render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <QueryClientProvider client={notFoundClient}>
          <CourseWorkspaceView topicId="unknown-topic" />
        </QueryClientProvider>
      </NextIntlClientProvider>,
    );

    expect(
      await screen.findByText(uzMessages.courseViews.workspace.notFoundTitle),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: uzMessages.courseViews.workspace.backToCourse }),
    ).toHaveAttribute('href', '/kurs');
    unmount();

    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation(() =>
        Promise.resolve(
          new Response(JSON.stringify({ error: { code: 'INTERNAL', message: 'Boom' } }), {
            status: 500,
          }),
        ),
      ),
    );

    const errClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <QueryClientProvider client={errClient}>
          <CourseWorkspaceView topicId="constitution" />
        </QueryClientProvider>
      </NextIntlClientProvider>,
    );

    expect(await screen.findByText(uzMessages.courseViews.workspace.loadError)).toBeInTheDocument();
  });

  it('renders topic header, LectureBody, and CourseStages', () => {
    const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
    client.setQueryData(courseKeys.workspace('constitution'), sampleWorkspace);
    client.setQueryData(sessionKeys.me(), null);
    client.setQueryData(attemptKeys.active(), { attempt: null });

    render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <QueryClientProvider client={client}>
          <CourseWorkspaceView topicId="constitution" />
        </QueryClientProvider>
      </NextIntlClientProvider>,
    );

    expect(
      screen.getByRole('heading', { level: 1, name: 'Konstitutsiyaviy huquq' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', {
        level: 2,
        name: uzMessages.courseViews.workspace.lectureTitle,
      }),
    ).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: '1-qism. Kirish' })).toBeInTheDocument();
    expect(screen.getByText('Konstitutsiya davlatning asosiy qonunidir.')).toBeInTheDocument();
    expect(screen.getAllByText(uzMessages.course.stage1Title).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText(uzMessages.course.stage2Title)).toBeInTheDocument();
    expect(screen.getByText(uzMessages.course.stage3Title)).toBeInTheDocument();
  });

  it('waits for session before fetching authenticated workspace and avoids redundant guest refetch', async () => {
    const sessionUser: SessionUser = {
      id: 'u-1',
      email: 'student@example.com',
      name: 'Course Holder',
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
        nextMinXp: 200,
        nextLabel: 'Stajyor',
      },
      attemptsCount: 0,
      bestPercent: null,
      bestGrade: null,
    };
    const authedWorkspace: CourseWorkspaceResponse = {
      ...sampleWorkspace,
      progress: {
        ...sampleWorkspace.progress,
        readAt: '2026-12-08T08:00:00.000Z',
      },
      stages: {
        ...sampleWorkspace.stages,
        s1Read: true,
        s2Unlocked: true,
      },
    };

    let courseFetches = 0;
    let abortedCourseFetches = 0;
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation((url: string, init?: RequestInit) => {
        if (url.endsWith('/auth/me')) {
          return Promise.resolve(new Response(JSON.stringify(sessionUser), { status: 200 }));
        }
        if (url.endsWith('/attempts/active')) {
          return Promise.resolve(new Response(JSON.stringify({ attempt: null }), { status: 200 }));
        }
        if (url.includes('/course/constitution')) {
          courseFetches += 1;
          init?.signal?.addEventListener('abort', () => {
            abortedCourseFetches += 1;
          });
          return new Promise<Response>((resolve) => {
            setTimeout(() => {
              resolve(new Response(JSON.stringify(authedWorkspace), { status: 200 }));
            }, 20);
          });
        }
        return Promise.resolve(new Response(JSON.stringify({}), { status: 404 }));
      }),
    );

    const authClient = new QueryClient({
      defaultOptions: { queries: { staleTime: 60_000, retry: false } },
    });
    const { unmount } = render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <QueryClientProvider client={authClient}>
          <CourseWorkspaceView topicId="constitution" initialData={sampleWorkspace} />
        </QueryClientProvider>
      </NextIntlClientProvider>,
    );

    expect(
      await screen.findByRole('button', { name: uzMessages.course.readDone }),
    ).toBeInTheDocument();
    expect(courseFetches).toBe(1);
    expect(abortedCourseFetches).toBe(0);
    unmount();

    courseFetches = 0;
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation((url: string) => {
        if (url.endsWith('/auth/me') || url.endsWith('/auth/refresh')) {
          return Promise.resolve(
            new Response(JSON.stringify({ error: { code: 'UNAUTHORIZED', message: 'No' } }), {
              status: 401,
            }),
          );
        }
        if (url.includes('/course/constitution')) {
          courseFetches += 1;
          return Promise.resolve(new Response(JSON.stringify(sampleWorkspace), { status: 200 }));
        }
        return Promise.resolve(new Response(JSON.stringify({}), { status: 404 }));
      }),
    );

    const guestClient = new QueryClient({
      defaultOptions: { queries: { staleTime: 60_000, retry: false } },
    });
    render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <QueryClientProvider client={guestClient}>
          <CourseWorkspaceView topicId="constitution" initialData={sampleWorkspace} />
        </QueryClientProvider>
      </NextIntlClientProvider>,
    );

    await waitFor(() => {
      expect(screen.getAllByText(uzMessages.course.signInLockReason)).toHaveLength(2);
    });
    expect(courseFetches).toBe(0);
  });
});
