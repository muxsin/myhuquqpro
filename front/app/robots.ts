import type { MetadataRoute } from 'next';
import { DEFAULT_SITE_URL } from '@/shared/config';

export default function robots(): MetadataRoute.Robots {
  const siteUrl = DEFAULT_SITE_URL.replace(/\/+$/, '');

  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
        disallow: [
          '/duel/',
          '/ru/duel/',
          '/en/duel/',
          '/api/',
          '/admin',
          '/admin/',
          '/ru/admin',
          '/ru/admin/',
          '/en/admin',
          '/en/admin/',
        ],
      },
    ],
    sitemap: `${siteUrl}/sitemap.xml`,
  };
}
