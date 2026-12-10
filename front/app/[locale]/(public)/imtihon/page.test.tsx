import type * as NextNavigationModule from 'next/navigation';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import uzMessages from '@/shared/i18n/messages/uz.json';

const { setRequestLocaleMock, notFoundMock } = vi.hoisted(() => ({
  setRequestLocaleMock: vi.fn(),
  notFoundMock: vi.fn(() => {
    throw new Error('NEXT_NOT_FOUND');
  }),
}));

vi.mock('next-intl/server', () => ({
  setRequestLocale: setRequestLocaleMock,
  getTranslations: async ({ namespace }: { namespace: 'testsViews.examIntro' | 'nav' }) => {
    const bundle =
      namespace === 'testsViews.examIntro'
        ? (uzMessages.testsViews.examIntro as Record<string, unknown>)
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

vi.mock('@/views/exam-intro', () => ({
  ExamIntroView: () => <div data-testid="exam-intro-view" />,
}));

import ExamIntroPage, { generateMetadata } from './page';

describe('app/[locale]/(public)/imtihon/page', () => {
  beforeEach(() => {
    setRequestLocaleMock.mockReset();
    notFoundMock.mockClear();
  });

  it('builds metadata, rejects invalid locale, and renders ExamIntroView with breadcrumb', async () => {
    const meta = await generateMetadata({ params: Promise.resolve({ locale: 'uz' }) });
    expect(meta.title).toBe(uzMessages.testsViews.examIntro.metaTitle);
    expect(await generateMetadata({ params: Promise.resolve({ locale: 'de' }) })).toEqual({});

    await expect(ExamIntroPage({ params: Promise.resolve({ locale: 'de' }) })).rejects.toThrow(
      'NEXT_NOT_FOUND',
    );

    const html = renderToStaticMarkup(
      await ExamIntroPage({ params: Promise.resolve({ locale: 'uz' }) }),
    );
    expect(html).toContain('data-testid="exam-intro-view"');
    expect(html).toContain('BreadcrumbList');
  });
});
