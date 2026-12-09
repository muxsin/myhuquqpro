import { NextRequest } from 'next/server';
import { describe, expect, it } from 'vitest';
import { config, proxy } from './proxy';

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

  it('overwrites client-spoofed x-nonce and Content-Security-Policy headers', () => {
    const request = new NextRequest('https://myhuquqpro.uz/', {
      headers: {
        'x-nonce': 'spoofed-nonce',
        'content-security-policy': "default-src 'unsafe-inline'",
      },
    });
    const response = proxy(request);

    const nonce = request.headers.get('x-nonce');
    const responseCsp = response.headers.get('Content-Security-Policy');
    const forwardedCsp = request.headers.get('Content-Security-Policy');

    expect(nonce).toBeTruthy();
    expect(nonce).not.toBe('spoofed-nonce');
    expect(responseCsp).toContain(`'nonce-${nonce}'`);
    expect(responseCsp).not.toContain('spoofed-nonce');
    expect(forwardedCsp).toBe(responseCsp);
  });

  it('sets x-pathname to request pathname and overwrites any client-spoofed x-pathname', () => {
    const cleanRequest = new NextRequest('https://myhuquqpro.uz/ru/dev');
    proxy(cleanRequest);
    expect(cleanRequest.headers.get('x-pathname')).toBe('/ru/dev');

    const spoofedRequest = new NextRequest('https://myhuquqpro.uz/dev', {
      headers: {
        'x-pathname': '/admin',
      },
    });
    proxy(spoofedRequest);
    expect(spoofedRequest.headers.get('x-pathname')).toBe('/dev');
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

  it('bypasses next-intl routing for .html requests while still setting nonce and CSP', () => {
    const request = new NextRequest('https://myhuquqpro.uz/huquq-milliy-sertifikat.html');
    const response = proxy(request);

    const nonce = request.headers.get('x-nonce');
    const csp = response.headers.get('Content-Security-Policy');

    expect(nonce).toBeTruthy();
    expect(csp).toContain(`'nonce-${nonce}'`);
    expect(response.status).toBe(200);
    expect(response.headers.get('location')).toBeNull();
    expect(response.headers.get('x-middleware-rewrite')).toBeNull();
  });

  it('matches .html routes while skipping static asset extensions', () => {
    const pattern = config.matcher[0];
    if (!pattern) {
      throw new Error('Matcher pattern missing');
    }
    const regex = new RegExp(`^${pattern}$`);

    expect(regex.test('/')).toBe(true);
    expect(regex.test('/about.html')).toBe(true);
    expect(regex.test('/konstitutsiya-test.html')).toBe(true);
    expect(regex.test('/favicon.ico')).toBe(false);
    expect(regex.test('/logo.png')).toBe(false);
    expect(regex.test('/_next/static/chunk.js')).toBe(false);
    expect(regex.test('/api/revalidate')).toBe(false);
  });
});
