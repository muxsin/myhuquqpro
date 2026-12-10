import type * as NextNavigationModule from 'next/navigation';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import uzMessages from '@/shared/i18n/messages/uz.json';

const { setRequestLocaleMock, headersMock, notFoundMock } = vi.hoisted(() => ({
  setRequestLocaleMock: vi.fn(),
  headersMock: vi.fn(async (): Promise<{ get: (name: string) => string | null }> => ({
    get: () => null,
  })),
  notFoundMock: vi.fn(() => {
    throw new Error('NEXT_NOT_FOUND');
  }),
}));

vi.mock('next-intl/server', () => ({
  setRequestLocale: setRequestLocaleMock,
  getTranslations: async () => {
    const bundle = uzMessages.authViews.register as Record<string, unknown>;
    return (key: string) => {
      const value = bundle[key];
      return typeof value === 'string' ? value : key;
    };
  },
}));

vi.mock('next/headers', () => ({ headers: headersMock }));
vi.mock('next/navigation', async () => {
  const actual = await vi.importActual<typeof NextNavigationModule>('next/navigation');
  return { ...actual, notFound: notFoundMock };
});

vi.mock('@/views/register', () => ({
  RegisterView: ({ nonce, next }: { nonce?: string; next?: string }) => (
    <div data-testid="register-view" data-nonce={nonce ?? ''} data-next={next ?? ''} />
  ),
}));

import RegisterPage, { generateMetadata } from './page';

describe('app/[locale]/(public)/royxatdan-otish/page', () => {
  beforeEach(() => {
    setRequestLocaleMock.mockReset();
    notFoundMock.mockClear();
    headersMock.mockResolvedValue({ get: () => null });
  });

  it('builds noindex metadata and rejects unsupported locales', async () => {
    const meta = await generateMetadata({
      params: Promise.resolve({ locale: 'uz' }),
      searchParams: Promise.resolve({}),
    });
    expect(meta.title).toBe(uzMessages.authViews.register.metaTitle);
    expect(
      await generateMetadata({
        params: Promise.resolve({ locale: 'de' }),
        searchParams: Promise.resolve({}),
      }),
    ).toEqual({});

    await expect(
      RegisterPage({
        params: Promise.resolve({ locale: 'de' }),
        searchParams: Promise.resolve({}),
      }),
    ).rejects.toThrow('NEXT_NOT_FOUND');
  });

  it('passes x-nonce and normalized next query param to RegisterView', async () => {
    headersMock.mockResolvedValue({ get: (name: string) => (name === 'x-nonce' ? 'n-2' : null) });
    const html1 = renderToStaticMarkup(
      await RegisterPage({
        params: Promise.resolve({ locale: 'uz' }),
        searchParams: Promise.resolve({ next: '/testlar' }),
      }),
    );
    expect(html1).toContain('data-nonce="n-2"');
    expect(html1).toContain('data-next="/testlar"');

    headersMock.mockResolvedValue({ get: () => null });
    const html2 = renderToStaticMarkup(
      await RegisterPage({
        params: Promise.resolve({ locale: 'en' }),
        searchParams: Promise.resolve({ next: ['/kurs'] }),
      }),
    );
    expect(html2).toContain('data-nonce=""');
    expect(html2).toContain('data-next="/kurs"');
  });
});
