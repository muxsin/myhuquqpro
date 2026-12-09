import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { getLandingPageServer, type LandingPageResponse } from '@/entities/site';
import { ApiError } from '@/shared/api';
import { isLandingSlug, LANDING_SLUGS, ROUTES, type LandingSlug } from '@/shared/config';
import {
  breadcrumbJsonLd,
  buildLocalePath,
  buildMetadata,
  JsonLd,
  legalServiceJsonLd,
  pickI18nText,
  webPageJsonLd,
} from '@/shared/lib';
import { LandingView } from '@/views/landing';

export const dynamicParams = false;

export function generateStaticParams() {
  return LANDING_SLUGS.map((slug) => ({ locale: 'uz', slug }));
}

type LandingPageProps = Readonly<{
  params: Promise<{ locale: string; slug: string }>;
}>;

const DESCRIPTION_MAX_LENGTH = 160;

function clipDescription(raw: string, maxLength = DESCRIPTION_MAX_LENGTH): string {
  const cleaned = raw.trim().replace(/\s+/g, ' ');
  if (cleaned.length <= maxLength) {
    return cleaned;
  }
  const sliceLimit = Math.max(1, maxLength - 1);
  const sliced = cleaned.slice(0, sliceLimit);
  const lastSpace = sliced.lastIndexOf(' ');
  const clipped = lastSpace > Math.floor(sliceLimit * 0.5) ? sliced.slice(0, lastSpace) : sliced;
  return `${clipped.replace(/[\s.,;:!?-]+$/u, '')}…`;
}

const loadLandingPage = cache(
  async (slug: LandingSlug): Promise<LandingPageResponse | null | undefined> => {
    try {
      return await getLandingPageServer(slug, { locale: 'uz' });
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) {
        return null;
      }
      return undefined;
    }
  },
);

export async function generateMetadata({ params }: LandingPageProps): Promise<Metadata> {
  const { locale, slug } = await params;
  if (locale !== 'uz' || !isLandingSlug(slug)) {
    return {};
  }

  const [data, t] = await Promise.all([
    loadLandingPage(slug),
    getTranslations({ locale: 'uz', namespace: 'landing' }),
  ]);
  if (data === null) {
    return {};
  }

  const item = data?.item;
  const title = item ? pickI18nText(item.title, 'uz') : t(`slugs.${slug}`);
  const description = clipDescription(
    item ? pickI18nText(item.description, 'uz') : t('fallbackDescription'),
  );
  const rawKeywords = item ? pickI18nText(item.keywords, 'uz') : '';
  const keywords = rawKeywords
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean);

  return buildMetadata({
    locale: 'uz',
    path: `/${slug}.html`,
    title,
    description,
    type: 'article',
    languages: ['uz'],
    ...(keywords.length > 0 ? { keywords } : {}),
  });
}

export default async function LandingRoutePage({ params }: LandingPageProps) {
  const { locale, slug } = await params;
  if (locale !== 'uz' || !isLandingSlug(slug)) {
    notFound();
  }

  setRequestLocale(locale);

  const [data, t, tNav] = await Promise.all([
    loadLandingPage(slug),
    getTranslations({ locale: 'uz', namespace: 'landing' }),
    getTranslations({ locale: 'uz', namespace: 'nav' }),
  ]);

  if (data === null) {
    notFound();
  }

  const item = data?.item;
  const htmlPath = `/${slug}.html`;
  const pageTitle = item ? pickI18nText(item.h1, 'uz') : t(`slugs.${slug}`);
  const pageDescription = clipDescription(
    item ? pickI18nText(item.description, 'uz') : t('fallbackDescription'),
  );

  const primaryJsonLd =
    slug === 'advokat-va-yuridik-maslahat'
      ? legalServiceJsonLd({ url: htmlPath, description: pageDescription })
      : webPageJsonLd({
          url: htmlPath,
          name: pageTitle,
          description: pageDescription,
          inLanguage: 'uz',
          ...(item?.updatedAt ? { dateModified: item.updatedAt } : {}),
        });

  const breadcrumbData = breadcrumbJsonLd([
    { name: tNav('home'), url: buildLocalePath(ROUTES.home, 'uz') },
    { name: pageTitle, url: htmlPath },
  ]);

  return (
    <>
      <JsonLd data={primaryJsonLd} />
      <JsonLd data={breadcrumbData} />
      <LandingView slug={slug} initialLanding={data} />
    </>
  );
}
