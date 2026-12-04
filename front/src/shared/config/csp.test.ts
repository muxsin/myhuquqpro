import { describe, expect, it } from 'vitest';
import { buildCspHeader, generateNonce } from './csp';

describe('csp', () => {
  it('generates distinct nonces', () => {
    const first = generateNonce();
    const second = generateNonce();

    expect(first).not.toBe(second);
    expect(first.length).toBeGreaterThan(10);
  });

  it('builds production CSP with required directives and nonce', () => {
    const csp = buildCspHeader({
      nonce: 'abc123',
      isDev: false,
      apiUrl: 'https://api.myhuquqpro.uz/api',
    });

    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain(
      "script-src 'self' 'nonce-abc123' https://accounts.google.com https://www.googletagmanager.com",
    );
    expect(csp).not.toContain("'unsafe-eval'");
    expect(csp).toContain("img-src 'self' data: https://i.ytimg.com");
    expect(csp).toContain(
      'frame-src https://www.youtube-nocookie.com https://www.muxsinjon.uz https://accounts.google.com',
    );
    expect(csp).toContain('https://api.myhuquqpro.uz');
    expect(csp).toContain("frame-ancestors 'none'");
  });

  it('includes unsafe-eval only in development and ignores invalid apiUrl', () => {
    const csp = buildCspHeader({
      nonce: 'dev-nonce',
      isDev: true,
      apiUrl: 'not-a-url',
    });

    expect(csp).toContain("'unsafe-eval'");
    expect(csp).toContain("connect-src 'self' https://accounts.google.com");
  });
});
