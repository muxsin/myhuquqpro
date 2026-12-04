import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import RootLayout from './layout';

describe('RootLayout', () => {
  it('renders html with uz lang and body children', () => {
    const html = renderToStaticMarkup(
      <RootLayout>
        <p>Body content</p>
      </RootLayout>,
    );

    expect(html).toContain('lang="uz"');
    expect(html).toContain('Body content');
  });
});
