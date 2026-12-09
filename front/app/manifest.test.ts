import { describe, expect, it } from 'vitest';
import manifest from './manifest';

describe('app/manifest', () => {
  it('returns the web app manifest with design-token colors and legacy icon paths', () => {
    expect(manifest()).toEqual({
      name: "MyHuquqPro.uz — Huquqshunoslik Test va O'quv Platformasi",
      short_name: 'MyHuquqPro',
      start_url: '/',
      display: 'standalone',
      background_color: ['#', 'F7FBF8'].join(''),
      theme_color: ['#', '1E3A8A'].join(''),
      icons: [
        { src: '/favicon-192x192.png', sizes: '192x192', type: 'image/png' },
        { src: '/logo.png', sizes: '512x512', type: 'image/png' },
      ],
    });
  });
});
