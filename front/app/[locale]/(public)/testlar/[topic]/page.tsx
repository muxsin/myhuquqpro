import type { Metadata } from 'next';
import { hasLocale } from 'next-intl';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { getTopicsServer } from '@/entities/topic';
import { ROUTES } from '@/shared/config';
import { routing, type AppLocale } from '@/shared/i18n';
import {
  breadcrumbJsonLd,
  buildLocalePath,
  buildMetadata,
  JsonLd,
  pickI18nText,
} from '@/shared/lib';
import { TopicDetailView } from '@/views/topic';

type TopicDetailPageProps = Readonly<{
  params: Promise<{ locale: string; topic: string }>;
}>;

function resolveTopicId(rawTopic: string): string {
  try {
    return decodeURIComponent(rawTopic);
  } catch {
    return rawTopic;
  }
}

const loadTopics = cache(async (locale: AppLocale) => {
  try {
    return await getTopicsServer({ locale });
  } catch {
    return undefined;
  }
});

export async function generateMetadata({ params }: TopicDetailPageProps): Promise<Metadata> {
  const { locale, topic } = await params;
  if (!hasLocale(routing.locales, locale)) {
    return {};
  }

  const topicId = resolveTopicId(topic);
  const [t, topicsResult] = await Promise.all([
    getTranslations({ locale, namespace: 'testsViews.topicDetail' }),
    loadTopics(locale),
  ]);
  const matchedTopic = topicsResult?.topics.find((item) => item.id === topicId);
  const topicName = matchedTopic ? pickI18nText(matchedTopic.name, locale) : undefined;

  return buildMetadata({
    locale,
    path: ROUTES.topicDetail(topic),
    title: topicName ? `${topicName} — ${t('metaTitle')}` : t('metaTitle'),
    description: topicName ? t('topicMetaDescription', { topic: topicName }) : t('metaDescription'),
  });
}

export default async function TopicDetailPage({ params }: TopicDetailPageProps) {
  const { locale, topic } = await params;
  if (!hasLocale(routing.locales, locale)) {
    notFound();
  }

  setRequestLocale(locale);
  const topicId = resolveTopicId(topic);
  const [tNav, topicsResult] = await Promise.all([
    getTranslations({ locale, namespace: 'nav' }),
    loadTopics(locale),
  ]);
  const matchedTopic = topicsResult?.topics.find((item) => item.id === topicId);
  const topicName = matchedTopic ? pickI18nText(matchedTopic.name, locale) : topicId;

  return (
    <>
      <JsonLd
        data={breadcrumbJsonLd([
          { name: tNav('home'), url: buildLocalePath(ROUTES.home, locale) },
          { name: tNav('tests'), url: buildLocalePath(ROUTES.tests, locale) },
          { name: topicName, url: buildLocalePath(ROUTES.topicDetail(topic), locale) },
        ])}
      />
      <TopicDetailView topicId={topicId} initialTopics={topicsResult?.topics} />
    </>
  );
}
