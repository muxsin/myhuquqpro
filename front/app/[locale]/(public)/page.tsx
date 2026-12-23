import type { Metadata } from 'next';
import { hasLocale } from 'next-intl';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { getArticlesServer, type ArticleListResponse } from '@/entities/article';
import { getLeaderboardServer, type LeaderboardResponse } from '@/entities/attempt';
import { getShopItemsServer, type ShopResponse } from '@/entities/shop-item';
import { getTopicsServer, type TopicsResponse } from '@/entities/topic';
import { ROUTES } from '@/shared/config';
import { routing } from '@/shared/i18n';
import { buildMetadata, JsonLd, organizationJsonLd, websiteJsonLd } from '@/shared/lib';
import { HomeView } from '@/views/home';

type LocaleHomePageProps = Readonly<{
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ q?: string | string[] }>;
}>;

function resolveInitialQuery(raw: string | string[] | undefined): string | undefined {
  if (typeof raw === 'string') {
    return raw;
  }
  if (Array.isArray(raw)) {
    return raw[0];
  }
  return undefined;
}

export async function generateMetadata({
  params,
}: Pick<LocaleHomePageProps, 'params'>): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) {
    return {};
  }

  const t = await getTranslations({ locale, namespace: 'home' });
  return buildMetadata({
    path: ROUTES.home,
    locale,
    title: t('metaTitle'),
    description: t('metaDescription'),
  });
}

export default async function LocaleHomePage({ params, searchParams }: LocaleHomePageProps) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) {
    notFound();
  }

  setRequestLocale(locale);

  const [topicsResult, leaderboardResult, shopResult, articlesResult, resolvedSearchParams, t] =
    await Promise.all([
      getTopicsServer({ locale }).catch((): TopicsResponse | undefined => undefined),
      getLeaderboardServer({ locale }).catch((): LeaderboardResponse | undefined => undefined),
      getShopItemsServer({ locale }).catch((): ShopResponse | undefined => undefined),
      getArticlesServer({ locale, size: 3 }).catch(
        (): ArticleListResponse | undefined => undefined,
      ),
      searchParams,
      getTranslations({ locale, namespace: 'home' }),
    ]);

  const homeDescription = t('metaDescription');

  return (
    <>
      <JsonLd data={websiteJsonLd({ locale, description: homeDescription })} />
      <JsonLd data={organizationJsonLd({ description: homeDescription })} />
      <HomeView
        initialTopics={topicsResult?.topics}
        initialLeaderboard={leaderboardResult}
        initialQuery={resolveInitialQuery(resolvedSearchParams.q)}
        materials={shopResult?.items}
        articles={articlesResult?.items}
      />
    </>
  );
}
