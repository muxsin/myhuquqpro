import type * as NextNavigationModule from 'next/navigation';
import type * as ReactModule from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { setRequestLocaleMock, notFoundMock, getCourseWorkspaceServerMock } = vi.hoisted(() => ({
  setRequestLocaleMock: vi.fn(),
  notFoundMock: vi.fn(() => {
    throw new Error('NEXT_NOT_FOUND');
  }),
  getCourseWorkspaceServerMock: vi.fn(),
}));

vi.mock('react', async (importOriginal) => {
  const actual = await importOriginal<typeof ReactModule>();
  return {
    ...actual,
    cache: <T extends (...args: never[]) => unknown>(fn: T) => fn,
  };
});

vi.mock('next-intl/server', () => ({
  getTranslations: vi.fn().mockResolvedValue((key: string) => key),
  setRequestLocale: setRequestLocaleMock,
}));

vi.mock('next/navigation', async (importOriginal) => {
  const actual = await importOriginal<typeof NextNavigationModule>();
  return {
    ...actual,
    notFound: notFoundMock,
  };
});

vi.mock('@/entities/course-progress', () => ({
  getCourseWorkspaceServer: getCourseWorkspaceServerMock,
}));

vi.mock('@/views/course-workspace', () => ({
  CourseWorkspaceView: ({ topicId, initialData }: { topicId: string; initialData: unknown }) => ({
    topicId,
    initialData,
  }),
}));

import CourseWorkspacePage, { generateMetadata } from './page';

describe('app/[locale]/kurs/[topic]/page', () => {
  beforeEach(() => {
    setRequestLocaleMock.mockReset();
    notFoundMock.mockClear();
    getCourseWorkspaceServerMock.mockReset();
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it('passes %25 without double-decoding and rejects unsafe path segments before serverFetch', async () => {
    getCourseWorkspaceServerMock.mockResolvedValueOnce(undefined);
    const el = await CourseWorkspacePage({
      params: Promise.resolve({ locale: 'uz', topic: '%25' }),
    });
    expect(getCourseWorkspaceServerMock).toHaveBeenCalledWith('%25', { locale: 'uz' });
    const children = (
      el as {
        props: {
          children: [
            { props: { data: { '@type': string; itemListElement: unknown[] } } },
            { props: { topicId: string } },
          ];
        };
      }
    ).props.children;
    expect(children[0].props.data['@type']).toBe('BreadcrumbList');
    expect(children[0].props.data.itemListElement).toHaveLength(3);
    expect(children[1].props.topicId).toBe('%25');

    getCourseWorkspaceServerMock.mockReset();

    for (const unsafeTopic of ['.', '..', 'foo/bar', 'foo\\bar']) {
      await expect(
        CourseWorkspacePage({
          params: Promise.resolve({ locale: 'uz', topic: unsafeTopic }),
        }),
      ).rejects.toThrow('NEXT_NOT_FOUND');
      expect(
        await generateMetadata({
          params: Promise.resolve({ locale: 'uz', topic: unsafeTopic }),
        }),
      ).toEqual({});
    }
    expect(notFoundMock).toHaveBeenCalledTimes(4);
    expect(getCourseWorkspaceServerMock).not.toHaveBeenCalled();
  });

  it('uses topic name in generateMetadata when course workspace resolves', async () => {
    getCourseWorkspaceServerMock.mockResolvedValueOnce({
      topic: {
        id: 'konstitutsiya',
        sort: 1,
        icon: 'landmark',
        name: { uz: 'Konstitutsiya', ru: 'Конституция', en: 'Constitution' },
        description: { uz: 'Asosiy qonun' },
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
    });

    const metadata = await generateMetadata({
      params: Promise.resolve({ locale: 'uz', topic: 'konstitutsiya' }),
    });

    expect(metadata.title).toBe('Konstitutsiya — metaTitle — MyHuquqPro.uz');
    expect(metadata.description).toBe('topicMetaDescription');
    expect(metadata.alternates).toMatchObject({
      canonical: 'https://myhuquqpro.uz/kurs/konstitutsiya',
    });
  });
});
