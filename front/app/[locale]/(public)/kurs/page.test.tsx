import type * as NextNavigationModule from 'next/navigation';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type * as CourseEntityModule from '@/entities/course-progress';
import uzMessages from '@/shared/i18n/messages/uz.json';

const { getCourseListServerMock, setRequestLocaleMock, notFoundMock } = vi.hoisted(() => ({
  getCourseListServerMock: vi.fn(),
  setRequestLocaleMock: vi.fn(),
  notFoundMock: vi.fn(() => {
    throw new Error('NEXT_NOT_FOUND');
  }),
}));

vi.mock('next-intl/server', () => ({
  setRequestLocale: setRequestLocaleMock,
  getTranslations: async ({ namespace }: { namespace: 'courseViews.list' | 'nav' }) => {
    const bundle =
      namespace === 'courseViews.list'
        ? (uzMessages.courseViews.list as Record<string, unknown>)
        : (uzMessages.nav as Record<string, unknown>);
    return (key: string) => {
      const value = bundle[key];
      return typeof value === 'string' ? value : key;
    };
  },
}));

vi.mock('next/navigation', async () => {
  const actual = await vi.importActual<typeof NextNavigationModule>('next/navigation');
  return { ...actual, notFound: notFoundMock };
});

vi.mock('@/entities/course-progress', async () => {
  const actual = await vi.importActual<typeof CourseEntityModule>('@/entities/course-progress');
  return { ...actual, getCourseListServer: getCourseListServerMock };
});

vi.mock('@/views/course-list', () => ({
  CourseListView: ({ initialData }: { initialData?: { topics: unknown[] } }) => (
    <div data-testid="course-list-view" data-count={String(initialData?.topics.length ?? -1)} />
  ),
}));

import CourseListPage, { generateMetadata } from './page';

describe('app/[locale]/(public)/kurs/page', () => {
  beforeEach(() => {
    getCourseListServerMock.mockReset();
    setRequestLocaleMock.mockReset();
    notFoundMock.mockClear();
  });

  it('builds metadata, rejects invalid locale, and handles fetch errors', async () => {
    const meta = await generateMetadata({ params: Promise.resolve({ locale: 'uz' }) });
    expect(meta.title).toBe(uzMessages.courseViews.list.metaTitle);
    expect(await generateMetadata({ params: Promise.resolve({ locale: 'de' }) })).toEqual({});

    await expect(CourseListPage({ params: Promise.resolve({ locale: 'de' }) })).rejects.toThrow(
      'NEXT_NOT_FOUND',
    );

    getCourseListServerMock.mockResolvedValue({ topics: [{ id: 'c1' }] });
    const html = renderToStaticMarkup(
      await CourseListPage({ params: Promise.resolve({ locale: 'uz' }) }),
    );
    expect(html).toContain('data-count="1"');
    expect(html).toContain('BreadcrumbList');

    getCourseListServerMock.mockRejectedValue(new Error('down'));
    const fallbackHtml = renderToStaticMarkup(
      await CourseListPage({ params: Promise.resolve({ locale: 'en' }) }),
    );
    expect(fallbackHtml).toContain('data-count="-1"');
  });
});
