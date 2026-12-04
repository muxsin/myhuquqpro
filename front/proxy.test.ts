import { NextRequest } from 'next/server';
import { describe, expect, it } from 'vitest';
import { proxy } from './proxy';

describe('proxy', () => {
  it('sets per-request nonce and CSP header on response and forwarded request', () => {
    const request = new NextRequest('https://myhuquqpro.uz/');
    const response = proxy(request);

    const csp = response.headers.get('Content-Security-Policy');
    const nonce = request.headers.get('x-nonce');

    expect(nonce).toBeTruthy();
    expect(csp).toBeTruthy();
    expect(csp).toContain(`'nonce-${nonce}'`);
    expect(csp).toContain('https://accounts.google.com');
    expect(csp).toContain('https://www.googletagmanager.com');
    expect(csp).toContain('https://i.ytimg.com');
    expect(csp).toContain('https://www.youtube-nocookie.com');
    expect(csp).toContain('https://www.muxsinjon.uz');
  });

  it('generates a fresh nonce per request and redirects /uz to /', () => {
    const first = proxy(new NextRequest('https://myhuquqpro.uz/ru'));
    const second = proxy(new NextRequest('https://myhuquqpro.uz/en'));
    const uzRedirect = proxy(new NextRequest('https://myhuquqpro.uz/uz'));

    expect(first.headers.get('Content-Security-Policy')).not.toBe(
      second.headers.get('Content-Security-Policy'),
    );
    expect(uzRedirect.status).toBe(307);
    expect(uzRedirect.headers.get('location')).toBe('https://myhuquqpro.uz/');
    expect(uzRedirect.headers.get('Content-Security-Policy')).toContain("default-src 'self'");
  });

  it('serves default uz on / regardless of Accept-Language header', () => {
    const request = new NextRequest('https://myhuquqpro.uz/', {
      headers: { 'accept-language': 'en-US,en;q=0.9,ru;q=0.8' },
    });
    const response = proxy(request);

    expect(response.status).toBe(200);
    expect(response.headers.get('location')).toBeNull();
    expect(response.headers.get('x-middleware-rewrite')).toBe('https://myhuquqpro.uz/uz');
  });
});
