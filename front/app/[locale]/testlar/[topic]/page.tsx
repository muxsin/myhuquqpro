import type { Metadata } from 'next';
import { hasLocale } from 'next-intl';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { ROUTES } from '@/shared/config';
import { routing } from '@/shared/i18n';
import { TopicDetailView } from '@/views/topic';

type TopicDetailPageProps = Readonly<{
  params: Promise<{ locale: string; topic: string }>;
}>;

export async function generateMetadata({ params }: TopicDetailPageProps): Promise<Metadata> {
  const { locale, topic } = await params;
  if (!hasLocale(routing.locales, locale)) {
    return {};
  }

  const t = await getTranslations({ locale, namespace: 'testsViews.topicDetail' });
  const path = ROUTES.topicDetail(topic);
  return {
    title: t('metaTitle'),
    description: t('metaDescription'),
    alternates: {
      canonical: locale === 'uz' ? path : `/${locale}${path}`,
      languages: {
        uz: path,
        ru: `/ru${path}`,
        en: `/en${path}`,
      },
    },
  };
}

export default async function TopicDetailPage({ params }: TopicDetailPageProps) {
  const { locale, topic } = await params;
  if (!hasLocale(routing.locales, locale)) {
    notFound();
  }

  setRequestLocale(locale);

  return <TopicDetailView topicId={decodeURIComponent(topic)} />;
}
