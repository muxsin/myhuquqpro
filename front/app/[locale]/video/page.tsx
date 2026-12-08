import type { Metadata } from 'next';
import { hasLocale } from 'next-intl';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { getTopicsServer, type TopicsResponse } from '@/entities/topic';
import { getVideosServer, type VideosResponse } from '@/entities/video';
import { ROUTES } from '@/shared/config';
import { routing } from '@/shared/i18n';
import { buildPublicPageMetadata } from '@/shared/lib';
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
  return buildPublicPageMetadata({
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

  const [videosResult, topicsResult] = await Promise.allSettled([
    getVideosServer({ locale }),
    getTopicsServer({ locale }),
  ]);

  const initialVideos: VideosResponse | undefined =
    videosResult.status === 'fulfilled' ? videosResult.value : undefined;
  const initialTopics: TopicsResponse | undefined =
    topicsResult.status === 'fulfilled' ? topicsResult.value : undefined;

  return <VideoView initialVideos={initialVideos} initialTopics={initialTopics} />;
}
