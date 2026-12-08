import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, renderHook, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetAuthRefreshState } from '@/shared/api';
import {
  courseKeys,
  CourseListResponseSchema,
  CourseWorkspaceResponseSchema,
  getCourseList,
  getCourseListServer,
  getCourseWorkspace,
  getCourseWorkspaceServer,
  markCourseRead,
  MarkCourseReadResponseSchema,
  StagePill,
  useCourseList,
  useCourseWorkspace,
  type CourseListResponse,
  type CourseWorkspaceResponse,
} from './index';

const sampleListResponse: CourseListResponse = {
  topics: [
    {
      id: 'constitution',
      sort: 1,
      icon: 'scroll-text',
      name: { uz: 'Konstitutsiyaviy huquq' },
      description: { uz: 'Asosiy qonun' },
      progress: {
        readAt: '2026-12-08T08:00:00.000Z',
        s2Best: 87,
        s2PassedAt: '2026-12-08T08:10:00.000Z',
        s3Best: 95,
        s3PassedAt: '2026-12-08T08:25:00.000Z',
      },
      certificateCode: 'MHP-2345-ABCD',
    },
  ],
};

const sampleWorkspace: CourseWorkspaceResponse = {
  topic: {
    id: 'constitution',
    sort: 1,
    icon: 'scroll-text',
    name: { uz: 'Konstitutsiyaviy huquq' },
    description: { uz: 'Asosiy qonun' },
  },
  lectures: [
    {
      id: 'lec-1',
      position: 0,
      heading: { uz: 'Kirish' },
      body: { uz: 'Matn' },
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

describe('entities/course-progress', () => {
  beforeEach(() => {
    resetAuthRefreshState();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    delete process.env['API_INTERNAL_URL'];
  });

  it('validates course list, workspace, and mark-read schemas', () => {
    expect(CourseListResponseSchema.parse(sampleListResponse)).toEqual(sampleListResponse);
    expect(CourseWorkspaceResponseSchema.parse(sampleWorkspace)).toEqual(sampleWorkspace);
    expect(MarkCourseReadResponseSchema.parse({ progress: sampleWorkspace.progress })).toEqual({
      progress: sampleWorkspace.progress,
    });
    expect(() =>
      CourseListResponseSchema.parse({
        topics: [
          {
            ...sampleListResponse.topics[0],
            progress: { ...sampleWorkspace.progress, s2Best: 101 },
          },
        ],
      }),
    ).toThrow();
  });

  it('calls client and server course endpoints with expected methods and no-store cache', async () => {
    process.env['API_INTERNAL_URL'] = 'http://127.0.0.1:4000/api';
    const fetchMock = vi.fn().mockImplementation((url: string, init?: RequestInit) => {
      if (url.endsWith('/course/constitution/read') && init?.method === 'POST') {
        return Promise.resolve(
          new Response(JSON.stringify({ progress: sampleListResponse.topics[0]!.progress }), {
            status: 200,
          }),
        );
      }
      if (url.includes('/course/constitution')) {
        return Promise.resolve(new Response(JSON.stringify(sampleWorkspace), { status: 200 }));
      }
      return Promise.resolve(new Response(JSON.stringify(sampleListResponse), { status: 200 }));
    });
    vi.stubGlobal('fetch', fetchMock);

    await expect(getCourseList()).resolves.toEqual(sampleListResponse);
    await expect(getCourseListServer({ locale: 'ru' })).resolves.toEqual(sampleListResponse);
    await expect(getCourseWorkspace('constitution')).resolves.toEqual(sampleWorkspace);
    await expect(getCourseWorkspaceServer('constitution', { locale: 'en' })).resolves.toEqual(
      sampleWorkspace,
    );
    await expect(markCourseRead('constitution')).resolves.toEqual({
      progress: sampleListResponse.topics[0]!.progress,
    });

    const [, serverListInit] = fetchMock.mock.calls[1] as [string, RequestInit];
    expect(serverListInit.cache).toBe('no-store');
    const [, serverWsInit] = fetchMock.mock.calls[3] as [string, RequestInit];
    expect(serverWsInit.cache).toBe('no-store');
  });

  it('marks initialData stale immediately (initialDataUpdatedAt: 0) so authenticated progress refetches', async () => {
    const serverInitial: CourseWorkspaceResponse = sampleWorkspace;
    const clientUpdated: CourseWorkspaceResponse = {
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

    const fetchMock = vi
      .fn()
      .mockImplementation((url: string) =>
        Promise.resolve(
          new Response(
            JSON.stringify(url.endsWith('/course') ? sampleListResponse : clientUpdated),
            { status: 200 },
          ),
        ),
      );
    vi.stubGlobal('fetch', fetchMock);

    const client = new QueryClient({
      defaultOptions: { queries: { staleTime: 60_000, retry: false } },
    });
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );

    const { result: listResult } = renderHook(
      () => useCourseList({ initialData: { topics: [] } }),
      { wrapper },
    );
    await waitFor(() => expect(listResult.current.topics).toEqual(sampleListResponse.topics));

    const { result: wsResult } = renderHook(
      () => useCourseWorkspace('constitution', { initialData: serverInitial }),
      { wrapper },
    );
    expect(wsResult.current.data).toEqual(serverInitial);
    await waitFor(() => expect(wsResult.current.data?.stages.s1Read).toBe(true));
    expect(
      client.getQueryState(courseKeys.workspace('constitution'))?.dataUpdatedAt,
    ).toBeGreaterThan(0);
  });

  it('isolates course cache by userKey and ignores guest initialData when signed in', async () => {
    const authedWorkspace: CourseWorkspaceResponse = {
      ...sampleWorkspace,
      progress: {
        ...sampleWorkspace.progress,
        readAt: '2026-12-08T10:00:00.000Z',
        s2Best: 85,
      },
      stages: {
        ...sampleWorkspace.stages,
        s1Read: true,
        s2Unlocked: true,
        s3Unlocked: true,
      },
    };
    const fetchMock = vi
      .fn()
      .mockImplementationOnce(() =>
        Promise.resolve(new Response(JSON.stringify(sampleWorkspace), { status: 200 })),
      )
      .mockImplementation(() =>
        Promise.resolve(new Response(JSON.stringify(authedWorkspace), { status: 200 })),
      );
    vi.stubGlobal('fetch', fetchMock);

    const client = new QueryClient({
      defaultOptions: { queries: { staleTime: 60_000, retry: false } },
    });
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );

    const { result, rerender } = renderHook(
      ({ userKey }: { userKey: string }) =>
        useCourseWorkspace('constitution', {
          initialData: sampleWorkspace,
          userKey,
        }),
      { wrapper, initialProps: { userKey: 'guest' } },
    );

    expect(result.current.data?.stages.s1Read).toBe(false);
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));

    rerender({ userKey: 'u-1' });
    expect(result.current.data).toBeUndefined();
    await waitFor(() => expect(result.current.data?.stages.s1Read).toBe(true));
    expect(client.getQueryData(courseKeys.workspace('constitution', 'u-1'))).toEqual(
      authedWorkspace,
    );
  });

  it('renders StagePill variants cleanly', () => {
    const { rerender } = render(<StagePill status="certified" label="Sertifikat olingan" />);
    expect(screen.getByText('Sertifikat olingan')).toBeInTheDocument();

    rerender(<StagePill status="locked" label="Yopiq" />);
    expect(screen.getByText('Yopiq')).toBeInTheDocument();

    rerender(<StagePill status="progress" label="Oraliq: 80% · Yakuniy: —" />);
    expect(screen.getByText('Oraliq: 80% · Yakuniy: —')).toBeInTheDocument();
  });
});
