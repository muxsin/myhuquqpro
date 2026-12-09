import type { Metadata } from 'next';
import { hasLocale } from 'next-intl';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { getLegalEnglishServer, type LegalEnglishResponse } from '@/entities/legal-term';
import { ROUTES } from '@/shared/config';
import { routing } from '@/shared/i18n';
import { breadcrumbJsonLd, buildLocalePath, buildMetadata, JsonLd } from '@/shared/lib';
import { LegalEnglishView } from '@/views/legal-english';

type LegalEnglishPageProps = Readonly<{
  params: Promise<{ locale: string }>;
}>;

export async function generateMetadata({ params }: LegalEnglishPageProps): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) {
    return {};
  }

  const t = await getTranslations({ locale, namespace: 'legalEnglish' });
  return buildMetadata({
    path: ROUTES.legalEnglish,
    locale,
    title: t('metaTitle'),
    description: t('metaDescription'),
  });
}

export default async function LegalEnglishPage({ params }: LegalEnglishPageProps) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) {
    notFound();
  }

  setRequestLocale(locale);

  const [initialData, tNav] = await Promise.all([
    getLegalEnglishServer({ locale }).catch((): LegalEnglishResponse | undefined => undefined),
    getTranslations({ locale, namespace: 'nav' }),
  ]);

  return (
    <>
      <JsonLd
        data={breadcrumbJsonLd([
          { name: tNav('home'), url: buildLocalePath(ROUTES.home, locale) },
          { name: tNav('legalEnglish'), url: buildLocalePath(ROUTES.legalEnglish, locale) },
        ])}
      />
      <LegalEnglishView initialData={initialData} />
    </>
  );
}
