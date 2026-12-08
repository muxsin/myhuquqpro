import type { Metadata } from 'next';
import { hasLocale } from 'next-intl';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import {
  getConsultingServer,
  getLawsServer,
  type ConsultingResponse,
  type LawsResponse,
} from '@/entities/law';
import { ROUTES } from '@/shared/config';
import { routing } from '@/shared/i18n';
import { buildPublicPageMetadata, serializeJsonLd } from '@/shared/lib';
import { buildConsultingJsonLd, ConsultingView } from '@/views/consulting';

type ConsultingPageProps = Readonly<{
  params: Promise<{ locale: string }>;
}>;

export async function generateMetadata({ params }: ConsultingPageProps): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) {
    return {};
  }

  const t = await getTranslations({ locale, namespace: 'consulting' });
  return buildPublicPageMetadata({
    path: ROUTES.consulting,
    locale,
    title: t('metaTitle'),
    description: t('metaDescription'),
  });
}

export default async function ConsultingPage({ params }: ConsultingPageProps) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) {
    notFound();
  }

  setRequestLocale(locale);

  const [consultingResult, lawsResult, tConsulting, tNav] = await Promise.all([
    getConsultingServer({ locale }).catch((): ConsultingResponse | undefined => undefined),
    getLawsServer({ locale }).catch((): LawsResponse | undefined => undefined),
    getTranslations({ locale, namespace: 'consulting' }),
    getTranslations({ locale, namespace: 'nav' }),
  ]);

  const jsonLd = buildConsultingJsonLd({
    locale,
    description: tConsulting('metaDescription'),
    homeLabel: tNav('home'),
    consultingLabel: tNav('consulting'),
  });

  return (
    <>
      <script type="application/ld+json">{serializeJsonLd(jsonLd)}</script>
      <ConsultingView initialConsulting={consultingResult} initialLaws={lawsResult} />
    </>
  );
}
