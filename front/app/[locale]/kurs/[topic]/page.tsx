import type { Metadata } from 'next';
import { hasLocale } from 'next-intl';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { getCourseWorkspaceServer, type CourseWorkspaceResponse } from '@/entities/course-progress';
import { ApiError } from '@/shared/api';
import { ROUTES } from '@/shared/config';
import { routing, type AppLocale } from '@/shared/i18n';
import {
  breadcrumbJsonLd,
  buildLocalePath,
  buildMetadata,
  isSafeRouteSegment,
  JsonLd,
  pickI18nText,
} from '@/shared/lib';
import { CourseWorkspaceView } from '@/views/course-workspace';

type CourseWorkspacePageProps = Readonly<{
  params: Promise<{ locale: string; topic: string }>;
}>;

type LoadCourseWorkspaceResult =
  | { readonly notFound: true }
  | { readonly notFound: false; readonly data: CourseWorkspaceResponse | undefined };

const loadCourseWorkspace = cache(
  async (topicId: string, locale: AppLocale): Promise<LoadCourseWorkspaceResult> => {
    try {
      const data = await getCourseWorkspaceServer(topicId, { locale });
      return { notFound: false, data };
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) {
        return { notFound: true };
      }
      return { notFound: false, data: undefined };
    }
  },
);

export async function generateMetadata({ params }: CourseWorkspacePageProps): Promise<Metadata> {
  const { locale, topic } = await params;
  const topicId = topic.trim();
  if (!hasLocale(routing.locales, locale) || !isSafeRouteSegment(topicId)) {
    return {};
  }

  const [t, result] = await Promise.all([
    getTranslations({ locale, namespace: 'courseViews.workspace' }),
    loadCourseWorkspace(topicId, locale),
  ]);

  if (result.notFound) {
    return {};
  }

  const topicName = result.data?.topic ? pickI18nText(result.data.topic.name, locale) : undefined;
  return buildMetadata({
    locale,
    path: ROUTES.courseTopic(topicId),
    title: topicName ? `${topicName} — ${t('metaTitle')}` : t('metaTitle'),
    description: topicName ? t('topicMetaDescription', { topic: topicName }) : t('metaDescription'),
  });
}

export default async function CourseWorkspacePage({ params }: CourseWorkspacePageProps) {
  const { locale, topic } = await params;
  if (!hasLocale(routing.locales, locale)) {
    notFound();
  }

  setRequestLocale(locale);

  const topicId = topic.trim();
  if (!isSafeRouteSegment(topicId)) {
    notFound();
  }

  const [result, tNav] = await Promise.all([
    loadCourseWorkspace(topicId, locale),
    getTranslations({ locale, namespace: 'nav' }),
  ]);

  if (result.notFound) {
    notFound();
  }

  const initialData = result.data;
  const topicName = initialData?.topic ? pickI18nText(initialData.topic.name, locale) : topicId;

  return (
    <>
      <JsonLd
        data={breadcrumbJsonLd([
          { name: tNav('home'), url: buildLocalePath(ROUTES.home, locale) },
          { name: tNav('course'), url: buildLocalePath(ROUTES.course, locale) },
          { name: topicName, url: buildLocalePath(ROUTES.courseTopic(topicId), locale) },
        ])}
      />
      <CourseWorkspaceView topicId={topicId} initialData={initialData} />
    </>
  );
}
