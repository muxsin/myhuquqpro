import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { courseKeys, type CourseListResponse } from '@/entities/course-progress';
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
});
