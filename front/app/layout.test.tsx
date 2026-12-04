import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('next/font/google', () => ({
  Geologica: () => ({
    variable: '--font-geologica',
    className: 'geologica-font',
  }),
}));

const { default: RootLayout } = await import('./layout');

describe('RootLayout', () => {
  it('renders html with uz lang, font variable, and body children', () => {
    const html = renderToStaticMarkup(
      <RootLayout>
        <p>Body content</p>
      </RootLayout>,
    );

    expect(html).toContain('lang="uz"');
    expect(html).toContain('--font-geologica');
    expect(html).toContain('Body content');
  });
});
