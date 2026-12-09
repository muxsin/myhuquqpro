import type * as NextNavigationModule from 'next/navigation';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { setRequestLocaleMock, notFoundMock, connectionMock, headersMock } = vi.hoisted(() => ({
  setRequestLocaleMock: vi.fn(),
  notFoundMock: vi.fn(() => {
    throw new Error('NEXT_NOT_FOUND');
  }),
  connectionMock: vi.fn().mockResolvedValue(undefined),
  headersMock: vi.fn(async () => new Headers([['x-nonce', 'test-nonce-123']])),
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

vi.mock('@/app/analytics', () => ({
  Ga4Analytics: ({ nonce }: { nonce?: string }) => (
    <div data-testid="ga4-analytics" data-nonce={nonce ?? ''} />
  ),
}));

const { default: LocaleLayout } = await import('./layout');

describe('LocaleLayout', () => {
  beforeEach(() => {
    setRequestLocaleMock.mockReset();
    notFoundMock.mockClear();
    connectionMock.mockClear();
    headersMock.mockImplementation(async () => new Headers([['x-nonce', 'test-nonce-123']]));
  });

  it('awaits connection, passes x-nonce to Ga4Analytics, and renders minimal locale shell', async () => {
    const element = await LocaleLayout({
      children: <p>Content</p>,
      params: Promise.resolve({ locale: 'ru' }),
    });
    const html = renderToStaticMarkup(element);

    expect(connectionMock).toHaveBeenCalledOnce();
    expect(setRequestLocaleMock).toHaveBeenCalledWith('ru');
    expect(html).toContain('lang="ru"');
    expect(html).toContain('--font-geologica');
    expect(html).toContain('data-nonce="test-nonce-123"');
    expect(html).toContain('Content');
  });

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
