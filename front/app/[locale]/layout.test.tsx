import type * as NextIntlModule from 'next-intl';
import type * as NextNavigationModule from 'next/navigation';
import type * as I18nModule from '@/shared/i18n';
import type { ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { setRequestLocaleMock, notFoundMock, connectionMock, headersMock, getTickerServerMock } =
  vi.hoisted(() => ({
    setRequestLocaleMock: vi.fn(),
    notFoundMock: vi.fn(() => {
      throw new Error('NEXT_NOT_FOUND');
    }),
    connectionMock: vi.fn().mockResolvedValue(undefined),
    headersMock: vi.fn(async () => new Headers([['x-nonce', 'test-nonce-123']])),
    getTickerServerMock: vi.fn().mockResolvedValue({
      lines: [{ text: { uz: 'Yangilik' }, url: 'https://lex.uz' }],
    }),
  }));

vi.mock('next/font/google', () => ({
  Geologica: () => ({
    variable: '--font-geologica',
    className: 'geologica-font',
  }),
}));

vi.mock('next/server', () => ({
  connection: connectionMock,
}));

vi.mock('next/headers', () => ({
  headers: headersMock,
}));

vi.mock('next-intl', async () => {
  const actual = await vi.importActual<typeof NextIntlModule>('next-intl');
  return {
    ...actual,
    NextIntlClientProvider: ({ children }: Readonly<{ children: ReactNode }>) => <>{children}</>,
  };
});

vi.mock('next-intl/server', () => ({
  setRequestLocale: setRequestLocaleMock,
}));

vi.mock('next/navigation', async () => {
  const actual = await vi.importActual<typeof NextNavigationModule>('next/navigation');
  return {
    ...actual,
    notFound: notFoundMock,
  };
});

vi.mock('@/shared/i18n', async () => {
  const actual = await vi.importActual<typeof I18nModule>('@/shared/i18n');
  return { ...actual, usePathname: () => '/' };
});

vi.mock('@/app/analytics', () => ({
  Ga4Analytics: ({ nonce }: { nonce?: string }) => (
    <div data-testid="ga4-analytics" data-nonce={nonce ?? ''} />
  ),
}));

vi.mock('@/entities/site', () => ({
  getTickerServer: getTickerServerMock,
}));

vi.mock('@/widgets/site-header', () => ({
  SiteHeader: () => <header data-testid="site-header" />,
}));

vi.mock('@/widgets/news-ticker', () => ({
  NewsTicker: ({ lines }: { lines: unknown[] }) => (
    <div data-testid="news-ticker" data-count={String(lines.length)} />
  ),
}));

vi.mock('@/widgets/site-footer', () => ({
  SiteFooter: () => <footer data-testid="site-footer" />,
}));

vi.mock('@/widgets/mobile-tab-bar', () => ({
  MobileTabBar: () => <nav data-testid="mobile-tab-bar" />,
}));

vi.mock('@/widgets/help-button', () => ({
  HelpButton: () => <div data-testid="help-button" />,
}));

const { default: LocaleLayout } = await import('./layout');

describe('LocaleLayout', () => {
  beforeEach(() => {
    setRequestLocaleMock.mockReset();
    notFoundMock.mockClear();
    connectionMock.mockClear();
    getTickerServerMock.mockClear();
    headersMock.mockImplementation(async () => new Headers([['x-nonce', 'test-nonce-123']]));
  });

  it('awaits connection, passes x-nonce to Ga4Analytics, and renders shell regions', async () => {
    const element = await LocaleLayout({
      children: <p>Content</p>,
      params: Promise.resolve({ locale: 'ru' }),
    });
    const html = renderToStaticMarkup(element);

    expect(connectionMock).toHaveBeenCalledOnce();
    expect(setRequestLocaleMock).toHaveBeenCalledWith('ru');
    expect(getTickerServerMock).toHaveBeenCalledWith({ locale: 'ru' });
    expect(html).toContain('lang="ru"');
    expect(html).toContain('--font-geologica');
    expect(html).toContain('data-testid="site-header"');
    expect(html).toContain('data-testid="news-ticker"');
    expect(html).toContain('data-count="1"');
    expect(html).toContain('data-testid="site-footer"');
    expect(html).toContain('data-testid="mobile-tab-bar"');
    expect(html).toContain('data-testid="help-button"');
    expect(html).toContain('data-nonce="test-nonce-123"');
    expect(html).toContain('Content');
  });

  it.each([
    { pathname: '/dev', locale: 'uz' },
    { pathname: '/ru/dev', locale: 'ru' },
  ])(
    'skips getTickerServer and omits public shell for standalone dev path $pathname',
    async ({ pathname, locale }) => {
      headersMock.mockImplementation(
        async () =>
          new Headers([
            ['x-nonce', 'dev-nonce-456'],
            ['x-pathname', pathname],
          ]),
      );

      const element = await LocaleLayout({
        children: <p>Dev Content</p>,
        params: Promise.resolve({ locale }),
      });
      const html = renderToStaticMarkup(element);

      expect(setRequestLocaleMock).toHaveBeenCalledWith(locale);
      expect(getTickerServerMock).not.toHaveBeenCalled();
      expect(html).toContain(`lang="${locale}"`);
      expect(html).toContain('--font-geologica');
      expect(html).toContain('data-nonce="dev-nonce-456"');
      expect(html).toContain('Dev Content');
      expect(html).not.toContain('data-testid="site-header"');
      expect(html).not.toContain('data-testid="news-ticker"');
      expect(html).not.toContain('data-testid="site-footer"');
      expect(html).not.toContain('data-testid="mobile-tab-bar"');
      expect(html).not.toContain('data-testid="help-button"');
    },
  );

  it('calls notFound for an unsupported locale', async () => {
    await expect(
      LocaleLayout({
        children: <p>Content</p>,
        params: Promise.resolve({ locale: 'de' }),
      }),
    ).rejects.toThrow('NEXT_NOT_FOUND');
    expect(notFoundMock).toHaveBeenCalledOnce();
  });
});
