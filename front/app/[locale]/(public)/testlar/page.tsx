import type { Metadata } from 'next';
import { hasLocale } from 'next-intl';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { cookies } from 'next/headers';
import { notFound } from 'next/navigation';
import { getLeaderboardServer, type LeaderboardResponse } from '@/entities/attempt';
import { getTopicsServer, type TopicsResponse } from '@/entities/topic';
import { ROUTES } from '@/shared/config';
import { routing } from '@/shared/i18n';
import { breadcrumbJsonLd, buildLocalePath, buildMetadata, JsonLd } from '@/shared/lib';
import { TopicsView } from '@/views/topics';

type TopicsPageProps = Readonly<{
  params: Promise<{ locale: string }>;
}>;

export async function generateMetadata({ params }: TopicsPageProps): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) {
    return {};
  }

  const t = await getTranslations({ locale, namespace: 'testsViews.topics' });
  return buildMetadata({
    locale,
    path: ROUTES.tests,
    title: t('metaTitle'),
    description: t('metaDescription'),
  });
}

export default async function TopicsPage({ params }: TopicsPageProps) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) {
    notFound();
  }

  setRequestLocale(locale);
  const [tNav, cookieStore, topicsResult, leaderboardResult] = await Promise.all([
    getTranslations({ locale, namespace: 'nav' }),
    cookies(),
    getTopicsServer({ locale }).catch((): TopicsResponse | undefined => undefined),
    getLeaderboardServer({ locale }).catch((): LeaderboardResponse | undefined => undefined),
  ]);
  const hasAttemptCookie =
    cookieStore.has('mhp_access') || cookieStore.has('mhp_refresh') || cookieStore.has('mhp_guest');

  return (
    <>
      <JsonLd
        data={breadcrumbJsonLd([
          { name: tNav('home'), url: buildLocalePath(ROUTES.home, locale) },
          { name: tNav('tests'), url: buildLocalePath(ROUTES.tests, locale) },
        ])}
      />
      <TopicsView
        initialTopics={topicsResult?.topics}
        initialLeaderboard={leaderboardResult}
        hasAttemptCookie={hasAttemptCookie}
      />
    </>
  );
}
