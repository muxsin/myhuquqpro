import { httpClient, serverFetch } from '@/shared/api';
import {
  articleCacheTag,
  ARTICLES_CACHE_TAG,
  ARTICLES_FETCH_SIZE,
  ARTICLES_REVALIDATE_SECONDS,
  type ArticleCategoryKey,
} from '@/shared/config';
import type { AppLocale } from '@/shared/i18n';
import type { ArticleDetailResponse, ArticleListResponse } from '../model/schemas';

export type GetArticlesOptions = {
  locale?: AppLocale | undefined;
  category?: ArticleCategoryKey | undefined;
  page?: number | undefined;
  size?: number | undefined;
  signal?: AbortSignal | undefined;
};

export type GetArticlesServerOptions = {
  locale: AppLocale;
  category?: ArticleCategoryKey | undefined;
  page?: number | undefined;
  size?: number | undefined;
  revalidate?: number | false | undefined;
  tags?: readonly string[] | undefined;
  signal?: AbortSignal | undefined;
};

export type GetArticleBySlugServerOptions = {
  locale: AppLocale;
  revalidate?: number | false | undefined;
  signal?: AbortSignal | undefined;
};

function buildArticlesListPath(params: {
  locale?: AppLocale | undefined;
  category?: ArticleCategoryKey | undefined;
  page?: number | undefined;
  size?: number | undefined;
}): string {
  const query = new URLSearchParams();
  if (params.category) {
    query.set('category', params.category);
  }
  if (params.page !== undefined) {
    query.set('page', String(params.page));
  }
  query.set('size', String(params.size ?? ARTICLES_FETCH_SIZE));
  if (params.locale) {
    query.set('locale', params.locale);
  }
  return `/articles?${query.toString()}`;
}

export async function getArticles(options?: GetArticlesOptions): Promise<ArticleListResponse> {
  const { ArticleListResponseSchema } = await import('../model/schemas');
  return httpClient.get(
    buildArticlesListPath({
      locale: options?.locale,
      category: options?.category,
      page: options?.page,
      size: options?.size,
    }),
    {
      schema: ArticleListResponseSchema,
      locale: options?.locale,
      signal: options?.signal,
    },
  );
}

export async function getArticlesServer(
  options: GetArticlesServerOptions,
): Promise<ArticleListResponse> {
  const { ArticleListResponseSchema } = await import('../model/schemas');
  return serverFetch(
    buildArticlesListPath({
      locale: options.locale,
      category: options.category,
      page: options.page,
      size: options.size ?? ARTICLES_FETCH_SIZE,
    }),
    {
      revalidate: options.revalidate ?? ARTICLES_REVALIDATE_SECONDS,
      tags: options.tags ? [...options.tags] : [ARTICLES_CACHE_TAG],
      locale: options.locale,
      schema: ArticleListResponseSchema,
      signal: options.signal,
    },
  );
}

export async function getArticleBySlugServer(
  slug: string,
  options: GetArticleBySlugServerOptions,
): Promise<ArticleDetailResponse> {
  const { ArticleDetailResponseSchema } = await import('../model/schemas');
  const query = new URLSearchParams({ locale: options.locale });
  return serverFetch(`/articles/${encodeURIComponent(slug)}?${query.toString()}`, {
    revalidate: options.revalidate ?? ARTICLES_REVALIDATE_SECONDS,
    tags: [ARTICLES_CACHE_TAG, articleCacheTag(slug)],
    locale: options.locale,
    schema: ArticleDetailResponseSchema,
    signal: options.signal,
  });
}
