import type { MetadataRoute } from 'next';
import { SITE_DOMAIN_TITLE, SITE_LOGO_PATH, SITE_LOGO_SIZE, SITE_NAME } from '@/shared/config';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: `${SITE_DOMAIN_TITLE} — Huquqshunoslik Test va O'quv Platformasi`,
    short_name: SITE_NAME,
    start_url: '/',
    display: 'standalone',
    background_color: '#F7FBF8',
    theme_color: '#1E3A8A',
    icons: [
      {
        src: '/favicon-192x192.png',
        sizes: '192x192',
        type: 'image/png',
      },
      {
        src: SITE_LOGO_PATH,
        sizes: `${SITE_LOGO_SIZE}x${SITE_LOGO_SIZE}`,
        type: 'image/png',
      },
    ],
  };
}
