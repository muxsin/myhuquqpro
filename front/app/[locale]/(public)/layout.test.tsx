import type * as NextIntlModule from 'next-intl';
import type * as NextNavigationModule from 'next/navigation';
import type * as I18nModule from '@/shared/i18n';
import type { ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { setRequestLocaleMock, notFoundMock, getTickerServerMock, cookiesMock } = vi.hoisted(() => ({
  setRequestLocaleMock: vi.fn(),
  notFoundMock: vi.fn(() => {
    throw new Error('NEXT_NOT_FOUND');
  }),
  getTickerServerMock: vi.fn().mockResolvedValue({
    lines: [{ text: { uz: 'Yangilik' }, url: 'https://lex.uz' }],
  }),
  cookiesMock: vi.fn(async () => ({
    has: () => false,
  })),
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

vi.mock('next/headers', () => ({
  cookies: cookiesMock,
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

const { default: PublicLayout } = await import('./layout');

describe('PublicLayout', () => {
  beforeEach(() => {
    setRequestLocaleMock.mockReset();
    notFoundMock.mockClear();
    getTickerServerMock.mockClear();
    cookiesMock.mockClear();
    cookiesMock.mockResolvedValue({ has: () => false });
    getTickerServerMock.mockResolvedValue({
      lines: [{ text: { uz: 'Yangilik' }, url: 'https://lex.uz' }],
    });
  });

  it('validates locale, fetches ticker, and renders public shell regions', async () => {
    const element = await PublicLayout({
      children: <p>Public Content</p>,
      params: Promise.resolve({ locale: 'ru' }),
    });
    const html = renderToStaticMarkup(element);

    expect(setRequestLocaleMock).toHaveBeenCalledWith('ru');
    expect(getTickerServerMock).toHaveBeenCalledWith({ locale: 'ru' });
    expect(html).toContain('data-testid="site-header"');
    expect(html).toContain('data-testid="news-ticker"');
    expect(html).toContain('data-count="1"');
    expect(html).toContain('data-testid="site-footer"');
    expect(html).toContain('data-testid="mobile-tab-bar"');
    expect(html).toContain('data-testid="help-button"');
    expect(html).toContain('Public Content');
  });

  it('falls back to empty ticker lines when getTickerServer fails', async () => {
    getTickerServerMock.mockRejectedValueOnce(new Error('Network error'));

    const element = await PublicLayout({
      children: <p>Fallback Content</p>,
      params: Promise.resolve({ locale: 'uz' }),
    });
    const html = renderToStaticMarkup(element);

    expect(setRequestLocaleMock).toHaveBeenCalledWith('uz');
    expect(getTickerServerMock).toHaveBeenCalledWith({ locale: 'uz' });
    expect(html).toContain('data-count="0"');
    expect(html).toContain('Fallback Content');
  });

  it('calls notFound for an unsupported locale without fetching ticker', async () => {
    await expect(
      PublicLayout({
        children: <p>Content</p>,
        params: Promise.resolve({ locale: 'de' }),
      }),
    ).rejects.toThrow('NEXT_NOT_FOUND');
    expect(notFoundMock).toHaveBeenCalledOnce();
    expect(getTickerServerMock).not.toHaveBeenCalled();
  });
});
