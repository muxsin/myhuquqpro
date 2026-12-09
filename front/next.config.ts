import type { NextConfig } from 'next';
import createNextIntlPlugin from 'next-intl/plugin';
import {
  buildLegacyRedirects,
  LEGACY_MAQOLA_REDIRECTS,
} from './src/shared/config/legacy-redirects';
import { LANDING_SLUGS } from './src/shared/config/site';

const withNextIntl = createNextIntlPlugin('./src/shared/i18n/request.ts');
const LANDING_SLUG_PATTERN = LANDING_SLUGS.join('|');

const nextConfig: NextConfig = {
  output: 'standalone',
  poweredByHeader: false,
  images: {
    remotePatterns: [
      { protocol: 'https', hostname: 'i.ytimg.com', pathname: '/vi/*/hqdefault.jpg' },
    ],
  },
  outputFileTracingRoot: import.meta.dirname,
  turbopack: {
    root: import.meta.dirname,
  },
  async rewrites() {
    const rawInternalUrl = process.env['API_INTERNAL_URL'] ?? 'http://127.0.0.1:4000/api';
    const trimmedInternalUrl = rawInternalUrl.replace(/\/+$/, '');
    const apiBase = trimmedInternalUrl.endsWith('/api')
      ? trimmedInternalUrl
      : `${trimmedInternalUrl}/api`;

    return {
      beforeFiles: [
        {
          source: '/api/:path((?!revalidate(?:/|$)).*)',
          destination: `${apiBase}/:path`,
        },
      ],
      afterFiles: [
        {
          source: `/:slug(${LANDING_SLUG_PATTERN}).html`,
          destination: '/uz/landing/:slug',
        },
      ],
    };
  },
  async redirects() {
    return buildLegacyRedirects(LEGACY_MAQOLA_REDIRECTS);
  },
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
          { key: 'X-Frame-Options', value: 'DENY' },
        ],
      },
    ];
  },
};

export default withNextIntl(nextConfig);
