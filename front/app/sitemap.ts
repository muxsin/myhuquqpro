import type { MetadataRoute } from 'next';
import { connection } from 'next/server';
import { getArticlesServer, type ArticleCardDto } from '@/entities/article';
import { getLandingPagesServer } from '@/entities/site';
import { getTopicsServer } from '@/entities/topic';
import {
  ARTICLES_FETCH_SIZE,
  DEFAULT_SITE_URL,
  LANDING_SLUGS,
  ROUTES,
  SITEMAP_CACHE_TAG,
  SITEMAP_REVALIDATE_SECONDS,
} from '@/shared/config';
import { LOCALES } from '@/shared/i18n';
import { buildLocalePath } from '@/shared/lib';

const SITEMAP_ARTICLES_CAP = 200;

const STATIC_PUBLIC_PATHS = [
  ROUTES.home,
  ROUTES.tests,
  ROUTES.exam,
  ROUTES.course,
  ROUTES.articles,
  ROUTES.videos,
  ROUTES.audio,
  ROUTES.cheatsheet,
  ROUTES.legalEnglish,
  ROUTES.consulting,
  ROUTES.shop,
  ROUTES.pro,
  ROUTES.dev,
] as const;

type SitemapEntry = MetadataRoute.Sitemap[number];

function buildLocalizedEntries(base: string, path: string, lastModified?: Date): SitemapEntry[] {
  const uzUrl = `${base}${buildLocalePath(path, 'uz')}`;
  const languages = {
    uz: uzUrl,
    ru: `${base}${buildLocalePath(path, 'ru')}`,
    en: `${base}${buildLocalePath(path, 'en')}`,
    'x-default': uzUrl,
  };

  return LOCALES.map((locale) => ({
    url: `${base}${buildLocalePath(path, locale)}`,
    ...(lastModified !== undefined ? { lastModified } : {}),
    alternates: { languages },
  }));
}

async function fetchAllPublishedArticles(): Promise<ArticleCardDto[]> {
  const collected: ArticleCardDto[] = [];
  const maxPages = Math.ceil(SITEMAP_ARTICLES_CAP / ARTICLES_FETCH_SIZE);

  for (let page = 1; page <= maxPages; page += 1) {
    const response = await getArticlesServer({
      locale: 'uz',
      page,
      size: ARTICLES_FETCH_SIZE,
      revalidate: SITEMAP_REVALIDATE_SECONDS,
      tags: [SITEMAP_CACHE_TAG],
    }).catch(() => undefined);

    if (!response || response.items.length === 0) {
      break;
    }

    collected.push(...response.items);
    if (collected.length >= response.total || collected.length >= SITEMAP_ARTICLES_CAP) {
      break;
    }
  }

  return collected.slice(0, SITEMAP_ARTICLES_CAP);
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  await connection();
  const base = DEFAULT_SITE_URL.replace(/\/+$/, '');

  const [topicsResult, articles, landingsResult] = await Promise.all([
    getTopicsServer({
      locale: 'uz',
      revalidate: SITEMAP_REVALIDATE_SECONDS,
      tags: [SITEMAP_CACHE_TAG],
    }).catch(() => ({ topics: [] })),
    fetchAllPublishedArticles(),
    getLandingPagesServer({
      locale: 'uz',
      revalidate: SITEMAP_REVALIDATE_SECONDS,
    }).catch(() => ({ items: [] })),
  ]);

  const staticEntries = STATIC_PUBLIC_PATHS.flatMap((path) => buildLocalizedEntries(base, path));

  const topicEntries = topicsResult.topics.flatMap((topic) =>
    buildLocalizedEntries(base, ROUTES.topicDetail(topic.id)),
  );

  const articleEntries = articles.flatMap((article) => {
    const parsedDate = new Date(article.updatedAt);
    const lastModified = Number.isNaN(parsedDate.getTime()) ? undefined : parsedDate;
    return buildLocalizedEntries(base, ROUTES.articleDetail(article.slug), lastModified);
  });

  const landingBySlug = new Map(landingsResult.items.map((item) => [item.slug, item]));
  const landingEntries: SitemapEntry[] = LANDING_SLUGS.map((slug) => {
    const url = `${base}/${slug}.html`;
    const row = landingBySlug.get(slug);
    const parsedDate = row ? new Date(row.updatedAt) : undefined;
    const lastModified = parsedDate && !Number.isNaN(parsedDate.getTime()) ? parsedDate : undefined;

    return {
      url,
      ...(lastModified !== undefined ? { lastModified } : {}),
      alternates: {
        languages: {
          uz: url,
          'x-default': url,
        },
      },
    };
  });

  return [...staticEntries, ...topicEntries, ...articleEntries, ...landingEntries];
}
