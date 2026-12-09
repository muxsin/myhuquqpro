import type { Metadata } from 'next';
import { hasLocale } from 'next-intl';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { getTopicsServer, type TopicsResponse } from '@/entities/topic';
import { getVideosServer, type VideosResponse } from '@/entities/video';
import { ROUTES } from '@/shared/config';
import { routing } from '@/shared/i18n';
import { breadcrumbJsonLd, buildLocalePath, buildMetadata, JsonLd } from '@/shared/lib';
import { VideoView } from '@/views/video';

type VideoPageProps = Readonly<{
  params: Promise<{ locale: string }>;
}>;

export async function generateMetadata({ params }: VideoPageProps): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) {
    return {};
  }

  const t = await getTranslations({ locale, namespace: 'video' });
  return buildMetadata({
    path: ROUTES.videos,
    locale,
    title: t('metaTitle'),
    description: t('metaDescription'),
  });
}

export default async function VideoPage({ params }: VideoPageProps) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) {
    notFound();
  }

  setRequestLocale(locale);

  const [videosResult, topicsResult, tNav] = await Promise.all([
    getVideosServer({ locale }).catch((): VideosResponse | undefined => undefined),
    getTopicsServer({ locale }).catch((): TopicsResponse | undefined => undefined),
    getTranslations({ locale, namespace: 'nav' }),
  ]);

  return (
    <>
      <JsonLd
        data={breadcrumbJsonLd([
          { name: tNav('home'), url: buildLocalePath(ROUTES.home, locale) },
          { name: tNav('videos'), url: buildLocalePath(ROUTES.videos, locale) },
        ])}
      />
      <VideoView initialVideos={videosResult} initialTopics={topicsResult} />
    </>
  );
}
