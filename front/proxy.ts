import { NextResponse, type NextRequest } from 'next/server';
import createMiddleware from 'next-intl/middleware';
import { buildCspHeader, generateNonce } from '@/shared/config';
import { routing } from '@/shared/i18n';

const handleI18nRouting = createMiddleware(routing);

export function proxy(request: NextRequest) {
  const nonce = generateNonce();
  const csp = buildCspHeader({
    nonce,
    isDev: process.env.NODE_ENV !== 'production',
    apiUrl: process.env['NEXT_PUBLIC_API_URL'],
    socketUrl: process.env['NEXT_PUBLIC_SOCKET_URL'],
  });

  request.headers.set('x-nonce', nonce);
  request.headers.set('x-pathname', request.nextUrl.pathname);
  request.headers.set('Content-Security-Policy', csp);

  if (request.nextUrl.pathname.endsWith('.html')) {
    const response = NextResponse.next({
      request: {
        headers: request.headers,
      },
    });
    response.headers.set('Content-Security-Policy', csp);
    return response;
  }

  const response = handleI18nRouting(request);
  response.headers.set('Content-Security-Policy', csp);

  return response;
}

export const config = {
  matcher: [
    '/((?!api|_next|_vercel|.*\\.(?:ico|png|jpg|jpeg|svg|webp|woff2|css|js|map|txt|xml|webmanifest)$).*)',
  ],
};
