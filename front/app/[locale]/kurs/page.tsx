import type { Metadata } from 'next';
import { hasLocale } from 'next-intl';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { getCourseListServer, type CourseListResponse } from '@/entities/course-progress';
import { ROUTES } from '@/shared/config';
import { routing } from '@/shared/i18n';
import { breadcrumbJsonLd, buildLocalePath, buildMetadata, JsonLd } from '@/shared/lib';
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
  return buildMetadata({
    locale,
    path: ROUTES.course,
    title: t('metaTitle'),
    description: t('metaDescription'),
  });
}

export default async function CourseListPage({ params }: CourseListPageProps) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) {
    notFound();
  }

  setRequestLocale(locale);

  const [initialData, tNav] = await Promise.all([
    getCourseListServer({ locale }).catch((): CourseListResponse | undefined => undefined),
    getTranslations({ locale, namespace: 'nav' }),
  ]);

  return (
    <>
      <JsonLd
        data={breadcrumbJsonLd([
          { name: tNav('home'), url: buildLocalePath(ROUTES.home, locale) },
          { name: tNav('course'), url: buildLocalePath(ROUTES.course, locale) },
        ])}
      />
      <CourseListView initialData={initialData} />
    </>
  );
}
