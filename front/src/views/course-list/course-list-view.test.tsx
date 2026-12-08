import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { courseKeys, type CourseListResponse } from '@/entities/course-progress';
import type { SessionUser } from '@/entities/session';
import { resetAuthRefreshState } from '@/shared/api';
import type * as I18nModule from '@/shared/i18n';
import uzMessages from '@/shared/i18n/messages/uz.json';
import { CourseListView } from './index';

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

const sampleList: CourseListResponse = {
  topics: [
    {
      id: 'constitution',
      sort: 1,
      icon: 'scroll-text',
      name: { uz: 'Konstitutsiyaviy huquq' },
      description: { uz: 'Asosiy qonun asoslari' },
      progress: {
        readAt: '2026-12-08T08:00:00.000Z',
        s2Best: 90,
        s2PassedAt: '2026-12-08T08:10:00.000Z',
        s3Best: 95,
        s3PassedAt: '2026-12-08T08:20:00.000Z',
      },
      certificateCode: 'MHP-2345-ABCD',
    },
    {
      id: 'civil',
      sort: 2,
      icon: 'briefcase',
      name: { uz: 'Fuqarolik huquqi' },
      description: { uz: 'Shartnomalar va mulk' },
      progress: {
        readAt: '2026-12-08T08:00:00.000Z',
        s2Best: 80,
        s2PassedAt: '2026-12-08T08:10:00.000Z',
        s3Best: null,
        s3PassedAt: null,
      },
      certificateCode: null,
    },
  ],
};

describe('views/course-list', () => {
  beforeEach(() => {
    resetAuthRefreshState();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('renders loading, error retry, empty state, and topic cards with certified or progress pills', async () => {
    const user = userEvent.setup();
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation(() => new Promise(() => undefined)),
    );

    const loadingClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const { unmount: unmountLoading } = render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <QueryClientProvider client={loadingClient}>
          <CourseListView />
        </QueryClientProvider>
      </NextIntlClientProvider>,
    );
    expect(screen.getByRole('status', { name: uzMessages.common.loading })).toBeInTheDocument();
    unmountLoading();

    let shouldSucceed = false;
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation(() => {
        if (!shouldSucceed) {
          return Promise.resolve(
            new Response(JSON.stringify({ error: { code: 'INTERNAL', message: 'Err' } }), {
              status: 500,
            }),
          );
        }
        return Promise.resolve(new Response(JSON.stringify({ topics: [] }), { status: 200 }));
      }),
    );

    const errorClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const { unmount: unmountError } = render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <QueryClientProvider client={errorClient}>
          <CourseListView />
        </QueryClientProvider>
      </NextIntlClientProvider>,
    );

    expect(await screen.findByText(uzMessages.courseViews.list.loadError)).toBeInTheDocument();
    shouldSucceed = true;
    await user.click(screen.getByRole('button', { name: uzMessages.common.retry }));
    await waitFor(() =>
      expect(screen.getByText(uzMessages.courseViews.list.emptyTitle)).toBeInTheDocument(),
    );
    unmountError();

    const dataClient = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
    dataClient.setQueryData(courseKeys.list(), sampleList);

    render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <QueryClientProvider client={dataClient}>
          <CourseListView />
        </QueryClientProvider>
      </NextIntlClientProvider>,
    );

    expect(screen.getByText('Konstitutsiyaviy huquq')).toBeInTheDocument();
    expect(screen.getByText(uzMessages.courseViews.list.certifiedPill)).toBeInTheDocument();
    expect(screen.getByText('Fuqarolik huquqi')).toBeInTheDocument();
    expect(screen.getByText('Oraliq: 80% · Yakuniy: —')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Konstitutsiyaviy huquq/i })).toHaveAttribute(
      'href',
      '/kurs/constitution',
    );
  });

  it('waits for session before fetching authenticated list and avoids redundant guest refetch', async () => {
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
    const guestList: CourseListResponse = {
      topics: sampleList.topics.map((topic) => ({
        ...topic,
        progress: { readAt: null, s2Best: null, s2PassedAt: null, s3Best: null, s3PassedAt: null },
        certificateCode: null,
      })),
    };

    let listFetches = 0;
    let abortedListFetches = 0;
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation((url: string, init?: RequestInit) => {
        if (url.endsWith('/auth/me')) {
          return Promise.resolve(new Response(JSON.stringify(sessionUser), { status: 200 }));
        }
        if (url.endsWith('/course')) {
          listFetches += 1;
          init?.signal?.addEventListener('abort', () => {
            abortedListFetches += 1;
          });
          return new Promise<Response>((resolve) => {
            setTimeout(() => {
              resolve(new Response(JSON.stringify(sampleList), { status: 200 }));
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
          <CourseListView initialData={guestList} />
        </QueryClientProvider>
      </NextIntlClientProvider>,
    );

    expect(await screen.findByText(uzMessages.courseViews.list.certifiedPill)).toBeInTheDocument();
    expect(listFetches).toBe(1);
    expect(abortedListFetches).toBe(0);
    unmount();

    listFetches = 0;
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
        if (url.endsWith('/course')) {
          listFetches += 1;
          return Promise.resolve(new Response(JSON.stringify(guestList), { status: 200 }));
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
          <CourseListView initialData={guestList} />
        </QueryClientProvider>
      </NextIntlClientProvider>,
    );

    await waitFor(() => {
      expect(screen.getAllByText('Oraliq: — · Yakuniy: —')).toHaveLength(2);
    });
    expect(listFetches).toBe(0);
  });
});
