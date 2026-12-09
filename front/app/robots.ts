import type { MetadataRoute } from 'next';
import { DEFAULT_SITE_URL } from '@/shared/config';

const LOCALE_PREFIXES = ['', '/ru', '/en'] as const;
const DISALLOW_PATHS = [
  '/admin',
  '/admin/',
  '/profil',
  '/profil/',
  '/test/',
  '/natija',
  '/natija/',
  '/duel',
  '/duel/',
] as const;

export default function robots(): MetadataRoute.Robots {
  const siteUrl = DEFAULT_SITE_URL.replace(/\/+$/, '');
  const localizedDisallows = LOCALE_PREFIXES.flatMap((prefix) =>
    DISALLOW_PATHS.map((path) => `${prefix}${path}`),
  );

  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
        disallow: ['/api/', ...localizedDisallows],
      },
    ],
    sitemap: `${siteUrl}/sitemap.xml`,
  };
}
