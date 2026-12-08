import { readJsonCache, writeJsonCache } from '../../core/cache/json-cache.js';
import type { RedisHandle } from '../../core/cache/redis.js';
import {
  ARTICLE_CACHE_TTL_SECONDS,
  ARTICLE_LIST_CACHE_PREFIX,
  ARTICLE_RELATED_LIMIT,
  ARTICLE_SLUG_CACHE_PREFIX,
  ARTICLE_SLUG_MAX,
  ARTICLE_SLUG_RE,
} from '../../core/config/articles.js';
import type { ArticleCategoryKey } from '../../core/config/articles.js';
import { APP_LOCALES, CACHE_OP_TIMEOUT_MS, DEFAULT_LOCALE } from '../../core/config/constants.js';
import type { AppLocale } from '../../core/config/constants.js';
import type { RootDatabase } from '../../core/db/tx.js';
import type { I18nText } from '../../core/db/types.js';
import { AppError } from '../../core/http/app-error.js';
import type { Logger } from '../../core/logger/logger.js';
import { renderArticleMarkdown } from './articles.markdown.js';
import {
  findPublishedArticleBySlug,
  findPublishedArticles,
  findRelatedPublishedArticles,
} from './articles.repository.js';
import type { PublishedArticleRow } from './articles.repository.js';
import { articleDetailResponseSchema, articleListResponseSchema } from './articles.schema.js';
import type {
  ArticleCardDto,
  ArticleDetailResponse,
  ArticleListResponse,
} from './articles.schema.js';

export type ArticlesServiceDeps = {
  db: RootDatabase;
  redis: RedisHandle | null;
  logger: Logger;
  cacheTimeoutMs?: number;
};

export type ListPublishedInput = {
  category?: ArticleCategoryKey | undefined;
  page: number;
  size: number;
  locale: AppLocale;
};

export type ArticlesService = {
  listPublished: (input: ListPublishedInput) => Promise<ArticleListResponse>;
  getPublishedBySlug: (slug: string, locale: AppLocale) => Promise<ArticleDetailResponse>;
};

export function articleListCacheKey(
  locale: AppLocale,
  category: ArticleCategoryKey | undefined,
  page: number,
  size: number,
): string {
  return `${ARTICLE_LIST_CACHE_PREFIX}${locale}:${category ?? 'all'}:${page}:${size}`;
}

export function articleSlugCacheKey(locale: AppLocale, slug: string): string {
  return `${ARTICLE_SLUG_CACHE_PREFIX}${locale}:${slug}`;
}

export function resolveArticleLocale(
  queryLocale: AppLocale | undefined,
  acceptLanguage: string | string[] | undefined,
): AppLocale {
  if (queryLocale) return queryLocale;
  if (typeof acceptLanguage !== 'string' || acceptLanguage.trim().length === 0) {
    return DEFAULT_LOCALE;
  }
  for (const part of acceptLanguage.split(',')) {
    const tag = part.split(';')[0]?.trim().toLowerCase() ?? '';
    for (const locale of APP_LOCALES) {
      if (tag === locale || tag.startsWith(`${locale}-`) || tag.startsWith(`${locale}_`)) {
        return locale;
      }
    }
  }
  return DEFAULT_LOCALE;
}

function pickLocalizedText(
  text: I18nText,
  locale: AppLocale,
): { value: string; locale: AppLocale } {
  if (locale !== 'uz') {
    const candidate = text[locale]?.trim();
    if (candidate && candidate.length > 0) {
      return { value: candidate, locale };
    }
  }
  return { value: text.uz, locale: 'uz' };
}

function toArticleCard(
  row: PublishedArticleRow,
  locale: AppLocale,
): { card: ArticleCardDto; bodyMarkdown: string } {
  const title = pickLocalizedText(row.title, locale).value;
  const summary = pickLocalizedText(row.summary, locale).value;
  const body = pickLocalizedText(row.body, locale);

  return {
    card: {
      id: row.id,
      legacyId: row.legacyId,
      slug: row.slug,
      category: row.category,
      relatedTopicId: row.relatedTopicId,
      title,
      summary,
      authorName: row.authorName,
      publishedAt: row.publishedAt ? row.publishedAt.toISOString() : null,
      updatedAt: row.updatedAt.toISOString(),
      readingMinutes: row.readingMinutes,
      contentLocale: body.locale,
    },
    bodyMarkdown: body.value,
  };
}

export function createArticlesService({
  db,
  redis,
  logger,
  cacheTimeoutMs = CACHE_OP_TIMEOUT_MS,
}: ArticlesServiceDeps): ArticlesService {
  return {
    async listPublished({
      category,
      page,
      size,
      locale,
    }: ListPublishedInput): Promise<ArticleListResponse> {
      const key = articleListCacheKey(locale, category, page, size);
      const cached = await readJsonCache({
        redis,
        logger,
        key,
        schema: articleListResponseSchema,
        timeoutMs: cacheTimeoutMs,
      });
      if (cached) return cached;

      const { rows, total } = await findPublishedArticles(db, { category, page, size });
      const items = rows.map((row) => toArticleCard(row, locale).card);
      const response: ArticleListResponse = { items, page, size, total };

      await writeJsonCache({
        redis,
        logger,
        key,
        value: response,
        ttlSeconds: ARTICLE_CACHE_TTL_SECONDS,
        timeoutMs: cacheTimeoutMs,
      });

      return response;
    },

    async getPublishedBySlug(slug: string, locale: AppLocale): Promise<ArticleDetailResponse> {
      if (slug.length === 0 || slug.length > ARTICLE_SLUG_MAX || !ARTICLE_SLUG_RE.test(slug)) {
        throw new AppError('NOT_FOUND', 'Article not found');
      }

      const key = articleSlugCacheKey(locale, slug);
      const cached = await readJsonCache({
        redis,
        logger,
        key,
        schema: articleDetailResponseSchema,
        timeoutMs: cacheTimeoutMs,
      });
      if (cached) return cached;

      const row = await findPublishedArticleBySlug(db, slug);
      if (!row) {
        throw new AppError('NOT_FOUND', 'Article not found');
      }

      const relatedRows = await findRelatedPublishedArticles(db, {
        category: row.category,
        excludeId: row.id,
        limit: ARTICLE_RELATED_LIMIT,
      });

      const { card, bodyMarkdown } = toArticleCard(row, locale);
      const rendered = renderArticleMarkdown(bodyMarkdown);

      const response: ArticleDetailResponse = {
        article: {
          ...card,
          readingMinutes: rendered.readingMinutes,
          html: rendered.html,
          toc: rendered.toc,
        },
        related: relatedRows.map((relatedRow) => toArticleCard(relatedRow, locale).card),
      };

      await writeJsonCache({
        redis,
        logger,
        key,
        value: response,
        ttlSeconds: ARTICLE_CACHE_TTL_SECONDS,
        timeoutMs: cacheTimeoutMs,
      });

      return response;
    },
  };
}
