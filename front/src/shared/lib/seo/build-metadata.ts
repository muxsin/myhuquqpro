import type { Metadata } from 'next';
import {
  DEFAULT_SITE_URL,
  SITE_DOMAIN_TITLE,
  SITE_LOGO_PATH,
  SITE_LOGO_SIZE,
} from '@/shared/config';
import type { AppLocale } from '@/shared/i18n';

const OG_LOCALE_MAP: Readonly<Record<AppLocale, string>> = {
  uz: 'uz_UZ',
  ru: 'ru_RU',
  en: 'en_US',
};

const DEFAULT_LANGUAGES: readonly AppLocale[] = ['uz', 'ru', 'en'];

export function buildLocalePath(path: string, locale: AppLocale): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  if (locale === 'uz') {
    return normalizedPath;
  }
  return normalizedPath === '/' ? `/${locale}` : `/${locale}${normalizedPath}`;
}

export type OpenGraphArticleFields = Readonly<{
  publishedTime?: string | undefined;
  modifiedTime?: string | undefined;
  expirationTime?: string | undefined;
  authors?: string | readonly string[] | undefined;
  section?: string | undefined;
  tags?: string | readonly string[] | undefined;
}>;

export type BuildMetadataInput = Readonly<{
  locale: AppLocale;
  path: string;
  title: string;
  description: string;
  type?: 'website' | 'article' | undefined;
  noindex?: boolean | undefined;
  languages?: readonly AppLocale[] | undefined;
  siteUrl?: string | undefined;
  keywords?: string | readonly string[] | undefined;
  other?: Metadata['other'] | undefined;
  openGraphArticle?: OpenGraphArticleFields | undefined;
}>;

function normalizeSiteUrl(siteUrl: string): string {
  return siteUrl.endsWith('/') ? siteUrl.slice(0, -1) : siteUrl;
}

function formatTitle(title: string): string {
  return /myhuquqpro/i.test(title) ? title : `${title} — ${SITE_DOMAIN_TITLE}`;
}

function buildLanguageAlternates(
  base: string,
  normalizedPath: string,
  languages: readonly AppLocale[],
  isRootHtmlOnly: boolean,
): Record<string, string> {
  const entries: Record<string, string> = {};
  for (const lang of languages) {
    const langPath = isRootHtmlOnly ? normalizedPath : buildLocalePath(normalizedPath, lang);
    entries[lang] = `${base}${langPath}`;
  }
  const xDefaultPath = isRootHtmlOnly ? normalizedPath : buildLocalePath(normalizedPath, 'uz');
  entries['x-default'] = `${base}${xDefaultPath}`;
  return entries;
}

export function buildMetadata({
  locale,
  path,
  title,
  description,
  type = 'website',
  noindex = false,
  languages = DEFAULT_LANGUAGES,
  siteUrl = DEFAULT_SITE_URL,
  keywords,
  other,
  openGraphArticle,
}: BuildMetadataInput): Metadata {
  const base = normalizeSiteUrl(siteUrl);
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const isRootHtmlOnly =
    languages.length === 1 && languages[0] === 'uz' && normalizedPath.endsWith('.html');
  const canonicalPath = isRootHtmlOnly ? normalizedPath : buildLocalePath(normalizedPath, locale);
  const canonicalUrl = `${base}${canonicalPath}`;
  const resolvedTitle = formatTitle(title);
  const logoUrl = `${base}${SITE_LOGO_PATH}`;

  const baseOpenGraph = {
    title: resolvedTitle,
    description,
    url: canonicalUrl,
    siteName: SITE_DOMAIN_TITLE,
    locale: OG_LOCALE_MAP[locale],
    images: [
      {
        url: logoUrl,
        width: SITE_LOGO_SIZE,
        height: SITE_LOGO_SIZE,
        alt: SITE_DOMAIN_TITLE,
      },
    ],
  };

  const openGraph: Metadata['openGraph'] =
    type === 'article'
      ? {
          ...baseOpenGraph,
          type: 'article',
          ...(openGraphArticle?.publishedTime !== undefined
            ? { publishedTime: openGraphArticle.publishedTime }
            : {}),
          ...(openGraphArticle?.modifiedTime !== undefined
            ? { modifiedTime: openGraphArticle.modifiedTime }
            : {}),
          ...(openGraphArticle?.expirationTime !== undefined
            ? { expirationTime: openGraphArticle.expirationTime }
            : {}),
          ...(openGraphArticle?.authors !== undefined
            ? {
                authors:
                  typeof openGraphArticle.authors === 'string'
                    ? openGraphArticle.authors
                    : [...openGraphArticle.authors],
              }
            : {}),
          ...(openGraphArticle?.section !== undefined ? { section: openGraphArticle.section } : {}),
          ...(openGraphArticle?.tags !== undefined
            ? {
                tags:
                  typeof openGraphArticle.tags === 'string'
                    ? openGraphArticle.tags
                    : [...openGraphArticle.tags],
              }
            : {}),
        }
      : {
          ...baseOpenGraph,
          type: 'website',
        };

  return {
    metadataBase: new URL(base),
    title: resolvedTitle,
    description,
    ...(keywords !== undefined
      ? { keywords: typeof keywords === 'string' ? keywords : [...keywords] }
      : {}),
    robots: noindex ? { index: false, follow: false } : { index: true, follow: true },
    alternates: noindex
      ? { canonical: canonicalUrl }
      : {
          canonical: canonicalUrl,
          languages: buildLanguageAlternates(base, normalizedPath, languages, isRootHtmlOnly),
        },
    openGraph,
    twitter: {
      card: 'summary',
      title: resolvedTitle,
      description,
      images: [logoUrl],
    },
    ...(other !== undefined ? { other } : {}),
  };
}
