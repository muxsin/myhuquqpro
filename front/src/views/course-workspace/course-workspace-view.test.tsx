import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { attemptKeys } from '@/entities/attempt';
import { courseKeys, type CourseWorkspaceResponse } from '@/entities/course-progress';
import { sessionKeys } from '@/entities/session';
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
});
