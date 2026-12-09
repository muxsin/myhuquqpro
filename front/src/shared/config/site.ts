export const SITE_DOMAIN_TITLE = 'MyHuquqPro.uz';
export const SITE_LOGO_PATH = '/logo.png';
export const SITE_LOGO_SIZE = 512;
export const VERIFICATION_FILE = 'google257f225617b7ee27.html';

export const OWNER_NAME = 'Muxsinjon';
export const OWNER_SITE_URL = 'https://www.muxsinjon.uz';
export const DEV_FRAME_URL = 'https://www.muxsinjon.uz/dev';
export const DEV_FRAME_TIMEOUT_MS = 10_000;

export const LANDING_SLUGS = [
  'huquq-milliy-sertifikat',
  'aliment-undirish-tartibi',
  'mehnat-tatili-va-mehnat-huquqi',
  'advokat-va-yuridik-maslahat',
  'qonun-va-konstitutsiya-testlari',
  'huquqiy-maqolalar-va-tahlil',
] as const;

export type LandingSlug = (typeof LANDING_SLUGS)[number];

export function isLandingSlug(slug: string): slug is LandingSlug {
  return (LANDING_SLUGS as readonly string[]).includes(slug);
}

export const LANDING_CACHE_TAG_PREFIX = 'landing:';
export const LANDING_REVALIDATE_SECONDS = 3_600;
export const SITEMAP_CACHE_TAG = 'sitemap';
export const SITEMAP_REVALIDATE_SECONDS = 3_600;
