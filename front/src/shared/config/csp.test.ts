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
    const frameDirective = csp.split('; ').find((part) => part.startsWith('frame-src ')) ?? '';
    expect(frameDirective).toBe(
      'frame-src https://www.youtube-nocookie.com https://www.muxsinjon.uz https://accounts.google.com',
    );
    expect(frameDirective).not.toContain('*');
    expect(csp).toContain('https://api.myhuquqpro.uz');
    expect(csp).toContain('wss://api.myhuquqpro.uz');
    expect(csp).toContain("frame-ancestors 'none'");
  });

  it('allows ws/wss connect-src origins for apiUrl and optional socketUrl without duplicates', () => {
    const csp = buildCspHeader({
      nonce: 'ws-nonce',
      isDev: false,
      apiUrl: 'http://127.0.0.1:4000/api',
      socketUrl: 'https://ws.myhuquqpro.uz',
    });

    expect(csp).toContain('http://127.0.0.1:4000 ws://127.0.0.1:4000');
    expect(csp).toContain('https://ws.myhuquqpro.uz wss://ws.myhuquqpro.uz');

    const deduped = buildCspHeader({
      nonce: 'ws-nonce',
      isDev: false,
      apiUrl: 'http://localhost:4000/api',
      socketUrl: 'http://localhost:4000',
    });
    const connectDirective =
      deduped.split('; ').find((part) => part.startsWith('connect-src ')) ?? '';
    expect(connectDirective.match(/ws:\/\/localhost:4000/g)).toHaveLength(1);
  });

  it('includes unsafe-eval only in development and ignores invalid apiUrl', () => {
    const csp = buildCspHeader({
      nonce: 'dev-nonce',
      isDev: true,
      apiUrl: 'not-a-url',
      socketUrl: 'invalid-socket-url',
    });

    expect(csp).toContain("'unsafe-eval'");
    expect(csp).toContain("connect-src 'self' https://accounts.google.com");
  });
});
