import type { Metadata } from 'next';
import { DEFAULT_SITE_URL } from '@/shared/config';
import type { AppLocale } from '@/shared/i18n';
import { buildLocalePath, buildMetadata } from './build-metadata';

export { buildLocalePath };

export type BuildPublicPageMetadataInput = Readonly<{
  path: string;
  locale: AppLocale;
  title: string;
  description: string;
  siteUrl?: string | undefined;
}>;

export function buildPublicPageMetadata({
  path,
  locale,
  title,
  description,
  siteUrl = DEFAULT_SITE_URL,
}: BuildPublicPageMetadataInput): Metadata {
  return buildMetadata({
    locale,
    path,
    title,
    description,
    siteUrl,
  });
}
