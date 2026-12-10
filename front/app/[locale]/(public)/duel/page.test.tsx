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
    const bundle = uzMessages.duel as Record<string, unknown>;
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

vi.mock('@/views/duel', () => ({
  DuelView: ({ isLegacy }: { isLegacy: boolean }) => (
    <div data-testid="duel-view" data-legacy={String(isLegacy)} />
  ),
}));

import DuelPage, { generateMetadata } from './page';

describe('app/[locale]/(public)/duel/page', () => {
  beforeEach(() => {
    setRequestLocaleMock.mockReset();
    notFoundMock.mockClear();
  });

  it('builds metadata, rejects invalid locale, and forwards legacy search param', async () => {
    const meta = await generateMetadata({
      params: Promise.resolve({ locale: 'uz' }),
      searchParams: Promise.resolve({}),
    });
    expect(meta.title).toBe(uzMessages.duel.metaTitle);
    expect(
      await generateMetadata({
        params: Promise.resolve({ locale: 'de' }),
        searchParams: Promise.resolve({}),
      }),
    ).toEqual({});

    await expect(
      DuelPage({ params: Promise.resolve({ locale: 'de' }), searchParams: Promise.resolve({}) }),
    ).rejects.toThrow('NEXT_NOT_FOUND');

    const html1 = renderToStaticMarkup(
      await DuelPage({
        params: Promise.resolve({ locale: 'uz' }),
        searchParams: Promise.resolve({ legacy: '1' }),
      }),
    );
    expect(html1).toContain('data-legacy="true"');

    const html2 = renderToStaticMarkup(
      await DuelPage({
        params: Promise.resolve({ locale: 'ru' }),
        searchParams: Promise.resolve({ legacy: ['0'] }),
      }),
    );
    expect(html2).toContain('data-legacy="false"');
  });
});
