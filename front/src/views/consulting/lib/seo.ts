import { CONTACTS, DEFAULT_SITE_URL, ROUTES, SITE_NAME } from '@/shared/config';
import type { AppLocale } from '@/shared/i18n';
import { buildLocalePath } from '@/shared/lib';

export type BuildConsultingJsonLdInput = Readonly<{
  locale: AppLocale;
  description: string;
  homeLabel: string;
  consultingLabel: string;
  siteUrl?: string | undefined;
}>;

export function buildConsultingJsonLd({
  locale,
  description,
  homeLabel,
  consultingLabel,
  siteUrl = DEFAULT_SITE_URL,
}: BuildConsultingJsonLdInput) {
  const base = siteUrl.endsWith('/') ? siteUrl.slice(0, -1) : siteUrl;
  const homeUrl = `${base}${buildLocalePath(ROUTES.home, locale)}`;
  const pageUrl = `${base}${buildLocalePath(ROUTES.consulting, locale)}`;

  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'LegalService',
        name: `${CONTACTS.lawyerName} — ${SITE_NAME}`,
        description,
        url: pageUrl,
        telephone: CONTACTS.phoneDisplay,
        areaServed: {
          '@type': 'Country',
          name: 'Uzbekistan',
        },
        provider: {
          '@type': 'Person',
          name: CONTACTS.lawyerName,
        },
        isPartOf: {
          '@type': 'WebSite',
          name: SITE_NAME,
          url: base,
        },
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          {
            '@type': 'ListItem',
            position: 1,
            name: homeLabel,
            item: homeUrl,
          },
          {
            '@type': 'ListItem',
            position: 2,
            name: consultingLabel,
            item: pageUrl,
          },
        ],
      },
    ],
  };
}
