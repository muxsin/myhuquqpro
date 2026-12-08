import type { Metadata } from 'next';
import { hasLocale } from 'next-intl';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { getCourseListServer, type CourseListResponse } from '@/entities/course-progress';
import { ROUTES } from '@/shared/config';
import { routing } from '@/shared/i18n';
import { CourseListView } from '@/views/course-list';

type CourseListPageProps = Readonly<{
  params: Promise<{ locale: string }>;
}>;

export async function generateMetadata({ params }: CourseListPageProps): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) {
    return {};
  }

  const t = await getTranslations({ locale, namespace: 'courseViews.list' });
  return {
    title: t('metaTitle'),
    description: t('metaDescription'),
    alternates: {
      canonical: locale === 'uz' ? ROUTES.course : `/${locale}${ROUTES.course}`,
      languages: {
        uz: ROUTES.course,
        ru: `/ru${ROUTES.course}`,
        en: `/en${ROUTES.course}`,
      },
    },
  };
}

export default async function CourseListPage({ params }: CourseListPageProps) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) {
    notFound();
  }

  setRequestLocale(locale);

  let initialData: CourseListResponse | undefined;
  try {
    initialData = await getCourseListServer({ locale });
  } catch {
    initialData = undefined;
  }

  return <CourseListView initialData={initialData} />;
}
