import { render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const usePathnameMock = vi.fn(() => '/testlar');
const useSearchParamsMock = vi.fn(() => new URLSearchParams('page=2'));

vi.mock('next/navigation', () => ({
  usePathname: usePathnameMock,
  useSearchParams: useSearchParamsMock,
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

  it('loads gtag script with nonce and records pageview', () => {
    const { container } = render(<Ga4Analytics gaId="G-TEST1234" nonce="nonce-1" />);
    const script = container.querySelector('script[data-testid="ga4-script"]');

    expect(script).toHaveAttribute(
      'data-src',
      'https://www.googletagmanager.com/gtag/js?id=G-TEST1234',
    );
    expect(script).toHaveAttribute('data-nonce', 'nonce-1');
    expect(window.dataLayer).toBeDefined();
    expect(window.dataLayer?.length).toBeGreaterThanOrEqual(2);
  });
});
