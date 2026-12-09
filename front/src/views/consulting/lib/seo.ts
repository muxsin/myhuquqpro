import { DEFAULT_SITE_URL, ROUTES } from '@/shared/config';
import type { AppLocale } from '@/shared/i18n';
import { breadcrumbJsonLd, buildLocalePath, legalServiceJsonLd } from '@/shared/lib';

export type BuildConsultingJsonLdInput = Readonly<{
  locale: AppLocale;
  description: string;
  homeLabel: string;
  consultingLabel: string;
  siteUrl?: string | undefined;
}>;

function stripContext<T extends Readonly<Record<string, unknown>>>(node: T): Omit<T, '@context'> {
  const copy: Record<string, unknown> = { ...node };
  delete copy['@context'];
  return copy as Omit<T, '@context'>;
}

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
      stripContext(
        legalServiceJsonLd({
          url: pageUrl,
          description,
          siteUrl: base,
        }),
      ),
      stripContext(
        breadcrumbJsonLd(
          [
            { name: homeLabel, url: homeUrl },
            { name: consultingLabel, url: pageUrl },
          ],
          base,
        ),
      ),
    ],
  };
}
