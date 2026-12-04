import { render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const usePathnameMock = vi.fn(() => '/testlar');

vi.mock('next/navigation', () => ({
  usePathname: usePathnameMock,
}));

vi.mock('next/script', () => ({
  default: ({ src, nonce }: { src?: string; nonce?: string }) => (
    <script data-testid="ga4-script" data-src={src} data-nonce={nonce} />
  ),
}));

const { Ga4Analytics } = await import('./ga4');

describe('Ga4Analytics', () => {
  afterEach(() => {
    delete window.gtag;
    delete window.dataLayer;
  });

  it('renders nothing when gaId is empty', () => {
    const { container } = render(<Ga4Analytics gaId="" />);
    expect(container).toBeEmptyDOMElement();
  });

  it('loads gtag script with nonce and records pathname-only pageview', () => {
    const { container } = render(<Ga4Analytics gaId="G-TEST1234" nonce="nonce-1" />);
    const script = container.querySelector('script[data-testid="ga4-script"]');

    expect(script).toHaveAttribute(
      'data-src',
      'https://www.googletagmanager.com/gtag/js?id=G-TEST1234',
    );
    expect(script).toHaveAttribute('data-nonce', 'nonce-1');
    expect(window.dataLayer).toBeDefined();
    const calls = window.dataLayer?.map((entry) => Array.from(entry as ArrayLike<unknown>));
    expect(calls).toContainEqual([
      'config',
      'G-TEST1234',
      {
        page_path: '/testlar',
        page_location: `${window.location.origin}/testlar`,
      },
    ]);
  });

  it('strips query parameters such as reset tokens from page_location', () => {
    window.history.replaceState({}, '', '/parol-tiklash?token=secret-reset-token');
    usePathnameMock.mockReturnValueOnce('/parol-tiklash');

    render(<Ga4Analytics gaId="G-TEST1234" />);

    const calls = window.dataLayer?.map((entry) => Array.from(entry as ArrayLike<unknown>));
    expect(calls).toContainEqual([
      'config',
      'G-TEST1234',
      {
        page_path: '/parol-tiklash',
        page_location: `${window.location.origin}/parol-tiklash`,
      },
    ]);
  });
});
