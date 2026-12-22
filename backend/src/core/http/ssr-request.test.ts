import { describe, expect, it } from 'vitest';
import { isSsrRequest } from './ssr-request.js';
import type { SsrRequestSource } from './ssr-request.js';

function makeReq(
  overrides: {
    method?: string;
    ip?: string | undefined;
    headers?: SsrRequestSource['headers'];
  } = {},
): SsrRequestSource {
  return {
    method: overrides.method ?? 'GET',
    headers: overrides.headers ?? {},
    socket: { remoteAddress: 'ip' in overrides ? overrides.ip : '127.0.0.1' },
  };
}

describe('isSsrRequest', () => {
  it.each(['127.0.0.1', '::1', '::ffff:127.0.0.1'])(
    'accepts GET and HEAD from the loopback socket %s',
    (ip) => {
      expect(isSsrRequest(makeReq({ ip }), 1)).toBe(true);
      expect(isSsrRequest(makeReq({ ip, method: 'HEAD' }), 1)).toBe(true);
    },
  );

  it.each(['203.0.113.5', '10.0.0.1', '::ffff:203.0.113.5', '2001:db8::1', '', undefined])(
    'rejects the socket address %s',
    (ip) => {
      expect(isSsrRequest(makeReq({ ip }), 1)).toBe(false);
    },
  );

  it.each(['POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'])('rejects %s', (method) => {
    expect(isSsrRequest(makeReq({ method }), 1)).toBe(false);
  });

  it.each(['', ' ', ',', '127.0.0.1', '::1', 'ssr', 'garbage', '1.2.3.4, 203.0.113.5'])(
    'rejects a request with the X-Forwarded-For value "%s"',
    (value) => {
      expect(isSsrRequest(makeReq({ headers: { 'x-forwarded-for': value } }), 1)).toBe(false);
    },
  );

  it('rejects everything when no proxy is trusted', () => {
    expect(isSsrRequest(makeReq(), 0)).toBe(false);
  });
});
