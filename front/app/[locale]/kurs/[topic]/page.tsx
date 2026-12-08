import type { Metadata } from 'next';
import { hasLocale } from 'next-intl';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { getCourseWorkspaceServer, type CourseWorkspaceResponse } from '@/entities/course-progress';
import { ApiError } from '@/shared/api';
import { ROUTES } from '@/shared/config';
import { routing } from '@/shared/i18n';
import { isSafeRouteSegment } from '@/shared/lib';
import { CourseWorkspaceView } from '@/views/course-workspace';

type CourseWorkspacePageProps = Readonly<{
  params: Promise<{ locale: string; topic: string }>;
}>;

export async function generateMetadata({ params }: CourseWorkspacePageProps): Promise<Metadata> {
  const { locale, topic } = await params;
  if (!hasLocale(routing.locales, locale) || !isSafeRouteSegment(topic)) {
    return {};
  }

  const t = await getTranslations({ locale, namespace: 'courseViews.workspace' });
  const path = ROUTES.courseTopic(topic.trim());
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

  let initialData: CourseWorkspaceResponse | undefined;
  try {
    initialData = await getCourseWorkspaceServer(topicId, { locale });
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) {
      notFound();
    }
    initialData = undefined;
  }

  return <CourseWorkspaceView topicId={topicId} initialData={initialData} />;
}
