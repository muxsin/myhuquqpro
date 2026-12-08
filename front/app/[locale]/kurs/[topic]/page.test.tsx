import type * as NextNavigationModule from 'next/navigation';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { setRequestLocaleMock, notFoundMock, getCourseWorkspaceServerMock } = vi.hoisted(() => ({
  setRequestLocaleMock: vi.fn(),
  notFoundMock: vi.fn(() => {
    throw new Error('NEXT_NOT_FOUND');
  }),
  getCourseWorkspaceServerMock: vi.fn(),
}));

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
    expect((el as { props: { topicId: string } }).props.topicId).toBe('%25');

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
});
