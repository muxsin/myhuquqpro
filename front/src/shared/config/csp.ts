const GOOGLE_IDENTITY_ORIGIN = 'https://accounts.google.com';
const GOOGLE_TAG_MANAGER_ORIGIN = 'https://www.googletagmanager.com';
const GOOGLE_ANALYTICS_ORIGINS = [
  'https://www.google-analytics.com',
  'https://analytics.google.com',
  'https://region1.google-analytics.com',
] as const;
const YOUTUBE_THUMB_ORIGIN = 'https://i.ytimg.com';
const YOUTUBE_EMBED_ORIGIN = 'https://www.youtube-nocookie.com';
const DEV_EMBED_ORIGIN = 'https://www.muxsinjon.uz';

function resolveOrigin(urlValue: string | undefined): string | null {
  if (!urlValue) {
    return null;
  }

  try {
    return new URL(urlValue).origin;
  } catch {
    return null;
  }
}

export function generateNonce(): string {
  return Buffer.from(crypto.randomUUID()).toString('base64');
}

export type BuildCspOptions = {
  nonce: string;
  isDev?: boolean;
  apiUrl?: string | undefined;
};

export function buildCspHeader({ nonce, isDev = false, apiUrl }: BuildCspOptions): string {
  const apiOrigin = resolveOrigin(apiUrl);
  const scriptSources = [
    "'self'",
    `'nonce-${nonce}'`,
    GOOGLE_IDENTITY_ORIGIN,
    GOOGLE_TAG_MANAGER_ORIGIN,
    ...(isDev ? ["'unsafe-eval'"] : []),
  ];
  const connectSources = [
    "'self'",
    GOOGLE_IDENTITY_ORIGIN,
    ...GOOGLE_ANALYTICS_ORIGINS,
    ...(apiOrigin ? [apiOrigin] : []),
  ];

  const directives = [
    "default-src 'self'",
    `script-src ${scriptSources.join(' ')}`,
    `style-src 'self' 'unsafe-inline' ${GOOGLE_IDENTITY_ORIGIN}`,
    `img-src 'self' data: ${YOUTUBE_THUMB_ORIGIN} https://www.google-analytics.com`,
    "font-src 'self'",
    `connect-src ${connectSources.join(' ')}`,
    `frame-src ${YOUTUBE_EMBED_ORIGIN} ${DEV_EMBED_ORIGIN} ${GOOGLE_IDENTITY_ORIGIN}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ];

  return directives.join('; ');
}
