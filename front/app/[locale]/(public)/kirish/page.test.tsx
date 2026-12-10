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
    const bundle = uzMessages.authViews.login as Record<string, unknown>;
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

vi.mock('@/views/login', () => ({
  LoginView: ({ nonce, next }: { nonce?: string; next?: string }) => (
    <div data-testid="login-view" data-nonce={nonce ?? ''} data-next={next ?? ''} />
  ),
}));

import LoginPage, { generateMetadata } from './page';

describe('app/[locale]/(public)/kirish/page', () => {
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
    expect(meta.title).toBe(uzMessages.authViews.login.metaTitle);
    expect(meta.robots).toEqual({ index: false, follow: false });
    expect(
      await generateMetadata({
        params: Promise.resolve({ locale: 'de' }),
        searchParams: Promise.resolve({}),
      }),
    ).toEqual({});

    await expect(
      LoginPage({
        params: Promise.resolve({ locale: 'de' }),
        searchParams: Promise.resolve({}),
      }),
    ).rejects.toThrow('NEXT_NOT_FOUND');
  });

  it('passes x-nonce and normalized next query param to LoginView', async () => {
    headersMock.mockResolvedValue({ get: (name: string) => (name === 'x-nonce' ? 'n-1' : null) });
    const html1 = renderToStaticMarkup(
      await LoginPage({
        params: Promise.resolve({ locale: 'uz' }),
        searchParams: Promise.resolve({ next: '/profil' }),
      }),
    );
    expect(html1).toContain('data-nonce="n-1"');
    expect(html1).toContain('data-next="/profil"');

    headersMock.mockResolvedValue({ get: () => null });
    const html2 = renderToStaticMarkup(
      await LoginPage({
        params: Promise.resolve({ locale: 'ru' }),
        searchParams: Promise.resolve({ next: ['/pro', '/other'] }),
      }),
    );
    expect(html2).toContain('data-nonce=""');
    expect(html2).toContain('data-next="/pro"');
  });
});
