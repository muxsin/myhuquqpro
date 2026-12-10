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
  getTranslations: async () => {
    const bundle = uzMessages.testsViews.notebook as Record<string, unknown>;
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

vi.mock('@/views/notebook', () => ({
  NotebookView: ({ initialTab }: { initialTab: string }) => (
    <div data-testid="notebook-view" data-tab={initialTab} />
  ),
}));

import NotebookPage, { generateMetadata } from './page';

describe('app/[locale]/(public)/profil/xatolar/page', () => {
  beforeEach(() => {
    setRequestLocaleMock.mockReset();
    notFoundMock.mockClear();
  });

  it('builds metadata, rejects invalid locale, and forwards normalized tab', async () => {
    const meta = await generateMetadata({
      params: Promise.resolve({ locale: 'uz' }),
      searchParams: Promise.resolve({}),
    });
    expect(meta.title).toBe(uzMessages.testsViews.notebook.metaTitle);
    expect(
      await generateMetadata({
        params: Promise.resolve({ locale: 'de' }),
        searchParams: Promise.resolve({}),
      }),
    ).toEqual({});

    await expect(
      NotebookPage({
        params: Promise.resolve({ locale: 'de' }),
        searchParams: Promise.resolve({}),
      }),
    ).rejects.toThrow('NEXT_NOT_FOUND');

    const html1 = renderToStaticMarkup(
      await NotebookPage({
        params: Promise.resolve({ locale: 'uz' }),
        searchParams: Promise.resolve({ tab: 'saved' }),
      }),
    );
    expect(html1).toContain('data-tab="saved"');

    const html2 = renderToStaticMarkup(
      await NotebookPage({
        params: Promise.resolve({ locale: 'en' }),
        searchParams: Promise.resolve({ tab: ['wrong'] }),
      }),
    );
    expect(html2).toContain('data-tab="wrong"');
  });
});
