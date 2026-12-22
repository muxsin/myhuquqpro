import createBundleAnalyzer from '@next/bundle-analyzer';
import type { NextConfig } from 'next';
import createNextIntlPlugin from 'next-intl/plugin';
import {
  buildLegacyRedirects,
  LEGACY_MAQOLA_REDIRECTS,
} from './src/shared/config/legacy-redirects';
import { LANDING_SLUGS } from './src/shared/config/site';

const withBundleAnalyzer = createBundleAnalyzer({
  enabled: process.env['ANALYZE'] === 'true',
  openAnalyzer: false,
});
const withNextIntl = createNextIntlPlugin('./src/shared/i18n/request.ts');
const LANDING_SLUG_PATTERN = LANDING_SLUGS.join('|');
const STATIC_ASSET_CACHE_PATHS = [
  '/logo.png',
  '/favicon.ico',
  '/favicon-48x48.png',
  '/favicon-192x192.png',
  '/apple-touch-icon.png',
  '/manifest.webmanifest',
] as const;

const nextConfig: NextConfig = {
  output: 'standalone',
  poweredByHeader: false,
  experimental: {
    optimizePackageImports: ['lucide-react', 'radix-ui'],
  },
  images: {
    localPatterns: [],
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
      ...STATIC_ASSET_CACHE_PATHS.map((source) => ({
        source,
        headers: [{ key: 'Cache-Control', value: 'public, max-age=86400' }],
      })),
    ];
  },
};

export default withBundleAnalyzer(withNextIntl(nextConfig));
