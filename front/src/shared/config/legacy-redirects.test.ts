import { describe, expect, it } from 'vitest';
import {
  buildLegacyRedirects,
  LEGACY_MAQOLA_REDIRECTS,
  type LegacyRedirectRule,
} from './legacy-redirects';

describe('shared/config/legacy-redirects', () => {
  it('defaults to an empty list until live maqola-*.html paths are mapped', () => {
    expect(LEGACY_MAQOLA_REDIRECTS).toEqual([]);
    expect(buildLegacyRedirects()).toEqual([]);
  });

  it('builds 301 redirects for valid /maqolalar destinations', () => {
    const entries: readonly LegacyRedirectRule[] = [
      { source: '/maqola-konstitutsiya.html', destination: '/maqolalar/konstitutsiya-asoslari' },
      { source: '/maqola-old.html', destination: '/maqolalar' },
    ];

    expect(buildLegacyRedirects(entries)).toEqual([
      {
        source: '/maqola-konstitutsiya.html',
        destination: '/maqolalar/konstitutsiya-asoslari',
        statusCode: 301,
      },
      {
        source: '/maqola-old.html',
        destination: '/maqolalar',
        statusCode: 301,
      },
    ]);
  });

  it('rejects sources missing a leading slash or destinations outside /maqolalar', () => {
    expect(() =>
      buildLegacyRedirects([{ source: 'maqola-1.html', destination: '/maqolalar/one' }]),
    ).toThrow(/start with "\/"/);

    expect(() =>
      buildLegacyRedirects([{ source: '/maqola-1.html', destination: 'https://evil.example' }]),
    ).toThrow(/under "\/maqolalar"/);

    expect(() =>
      buildLegacyRedirects([{ source: '/maqola-1.html', destination: '/maqolalar-evil' }]),
    ).toThrow(/under "\/maqolalar"/);
  });
});
