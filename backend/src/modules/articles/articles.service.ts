import { writeAudit } from '../../core/audit/write-audit.js';
import {
  invalidateCacheByPrefix,
  readJsonCache,
  writeJsonCache,
} from '../../core/cache/json-cache.js';
import type { RedisHandle } from '../../core/cache/redis.js';
import { revalidationTags } from '../../core/revalidate/tags.js';
import {
  ARTICLE_CACHE_TTL_SECONDS,
  ARTICLE_CATEGORIES,
  ARTICLE_DEFAULT_AUTHOR,
  ARTICLE_LIST_CACHE_PREFIX,
  ARTICLE_RELATED_LIMIT,
  ARTICLE_SLUG_CACHE_PREFIX,
  ARTICLE_SLUG_MAX,
  ARTICLE_SLUG_RE,
} from '../../core/config/articles.js';
import type { ArticleCategoryKey } from '../../core/config/articles.js';
import { APP_LOCALES, CACHE_OP_TIMEOUT_MS, DEFAULT_LOCALE } from '../../core/config/constants.js';
import type { AppLocale } from '../../core/config/constants.js';
import { PG_ERROR, isPgError } from '../../core/db/errors.js';
import { withTx } from '../../core/db/tx.js';
import type { RootDatabase, Tx } from '../../core/db/tx.js';
import type { I18nText } from '../../core/db/types.js';
import { AppError } from '../../core/http/app-error.js';
import type { Logger } from '../../core/logger/logger.js';
import type { Revalidator } from '../../core/revalidate/revalidate.js';
import { computeReadingMinutes, renderArticleMarkdown } from './articles.markdown.js';
import {
  findActiveArticleIdBySlug,
  findAdminArticleById,
  findAdminArticles,
  findPublishedArticleBySlug,
  findPublishedArticles,
  findRelatedPublishedArticles,
  insertArticle,
  setArticlePublishState,
  softDeleteArticleById,
  topicExistsById,
  updateArticleById,
} from './articles.repository.js';
import type {
  AdminArticleListRow,
  AdminArticleRow,
  PublishedArticleCardRow,
  PublishedArticleRow,
} from './articles.repository.js';
import { articleDetailResponseSchema, articleListResponseSchema } from './articles.schema.js';
import type {
  AdminArticleDetailDto,
  AdminArticleListItemDto,
  AdminArticleListResponse,
  AdminArticleResponse,
  AdminDeleteArticleResponse,
  AdminListArticlesQuery,
  ArticleCardDto,
  ArticleDetailResponse,
  ArticleListResponse,
  CreateArticleBody,
  PreviewArticleResponse,
  UpdateArticleBody,
} from './articles.schema.js';

export type ArticlesServiceDeps = {
  db: RootDatabase;
  redis: RedisHandle | null;
  logger: Logger;
  revalidator?: Revalidator | undefined;
  now?: (() => Date) | undefined;
  cacheTimeoutMs?: number;
};

export type ListPublishedInput = {
  category?: ArticleCategoryKey | undefined;
  page: number;
  size: number;
  locale: AppLocale;
};

export type AdminActorContext = {
  actorId: string;
  ip: string | null;
};

export type ArticlesService = {
  listPublished: (input: ListPublishedInput) => Promise<ArticleListResponse>;
  getPublishedBySlug: (slug: string, locale: AppLocale) => Promise<ArticleDetailResponse>;
  adminList: (query: AdminListArticlesQuery) => Promise<AdminArticleListResponse>;
  adminGetById: (id: string) => Promise<AdminArticleResponse>;
  adminPreview: (markdown: string) => PreviewArticleResponse;
  adminCreate: (
    input: CreateArticleBody,
    actor: AdminActorContext,
  ) => Promise<AdminArticleResponse>;
  adminUpdate: (
    id: string,
    input: UpdateArticleBody,
    actor: AdminActorContext,
  ) => Promise<AdminArticleResponse>;
  adminPublish: (id: string, actor: AdminActorContext) => Promise<AdminArticleResponse>;
  adminUnpublish: (id: string, actor: AdminActorContext) => Promise<AdminArticleResponse>;
  adminDelete: (id: string, actor: AdminActorContext) => Promise<AdminDeleteArticleResponse>;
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

function resolvePublishedCardLocale(
  row: Pick<PublishedArticleCardRow, 'hasRuBody' | 'hasEnBody'>,
  locale: AppLocale,
): AppLocale {
  if (locale === 'ru' && row.hasRuBody) return 'ru';
  if (locale === 'en' && row.hasEnBody) return 'en';
  return 'uz';
}

function toPublishedCardFromSummaryRow(
  row: PublishedArticleCardRow,
  locale: AppLocale,
): ArticleCardDto {
  return {
    id: row.id,
    legacyId: row.legacyId,
    slug: row.slug,
    category: row.category,
    relatedTopicId: row.relatedTopicId,
    title: pickLocalizedText(row.title, locale).value,
    summary: pickLocalizedText(row.summary, locale).value,
    authorName: row.authorName,
    publishedAt: row.publishedAt ? row.publishedAt.toISOString() : null,
    updatedAt: row.updatedAt.toISOString(),
    readingMinutes: row.readingMinutes,
    contentLocale: resolvePublishedCardLocale(row, locale),
  };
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

function toAdminListItem(row: AdminArticleListRow): AdminArticleListItemDto {
  return {
    id: row.id,
    legacyId: row.legacyId,
    slug: row.slug,
    category: row.category,
    relatedTopicId: row.relatedTopicId,
    title: row.title,
    summary: row.summary,
    authorName: row.authorName,
    status: row.status,
    publishedAt: row.publishedAt ? row.publishedAt.toISOString() : null,
    readingMinutes: row.readingMinutes,
    slugLocked: row.publishedAt !== null,
    createdBy: row.createdBy,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function toAdminDetail(row: AdminArticleRow): AdminArticleDetailDto {
  return {
    ...toAdminListItem(row),
    body: row.body,
  };
}

function toAuditSnapshot(row: AdminArticleRow) {
  return {
    id: row.id,
    legacyId: row.legacyId,
    slug: row.slug,
    category: row.category,
    relatedTopicId: row.relatedTopicId,
    title: row.title,
    summary: row.summary,
    body: row.body,
    authorName: row.authorName,
    status: row.status,
    publishedAt: row.publishedAt ? row.publishedAt.toISOString() : null,
    readingMinutes: row.readingMinutes,
    createdBy: row.createdBy,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    deletedAt: row.deletedAt ? row.deletedAt.toISOString() : null,
  };
}

function stripUndefinedI18n(input: {
  uz: string;
  ru?: string | undefined;
  en?: string | undefined;
}): I18nText {
  return {
    uz: input.uz,
    ...(input.ru !== undefined ? { ru: input.ru } : {}),
    ...(input.en !== undefined ? { en: input.en } : {}),
  };
}

async function resolveTopicForCreate(
  tx: Tx,
  category: ArticleCategoryKey,
  requestedTopicId: string | null | undefined,
): Promise<string | null> {
  if (requestedTopicId !== undefined) {
    if (requestedTopicId === null) return null;
    const exists = await topicExistsById(tx, requestedTopicId);
    if (!exists) {
      throw new AppError('VALIDATION_ERROR', 'Invalid related topic');
    }
    return requestedTopicId;
  }

  const defaultTopicId = ARTICLE_CATEGORIES[category].defaultRelatedTopicId;
  return (await topicExistsById(tx, defaultTopicId)) ? defaultTopicId : null;
}

export function createArticlesService({
  db,
  redis,
  logger,
  revalidator,
  now = () => new Date(),
  cacheTimeoutMs = CACHE_OP_TIMEOUT_MS,
}: ArticlesServiceDeps): ArticlesService {
  async function afterWrite(slug: string, oldSlug?: string): Promise<void> {
    await Promise.all([
      invalidateCacheByPrefix({
        redis,
        logger,
        prefix: ARTICLE_LIST_CACHE_PREFIX,
        timeoutMs: cacheTimeoutMs,
      }),
      invalidateCacheByPrefix({
        redis,
        logger,
        prefix: ARTICLE_SLUG_CACHE_PREFIX,
        timeoutMs: cacheTimeoutMs,
      }),
    ]);

    if (!revalidator) return;
    const tags = revalidationTags('article', { slug, previousSlug: oldSlug });
    try {
      await revalidator.revalidateTags(tags);
    } catch (error) {
      logger.error({ err: error, tags }, 'front cache revalidation failed');
    }
  }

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
      const items = rows.map((row) => toPublishedCardFromSummaryRow(row, locale));
      const response: ArticleListResponse = { items, page, size, total };

      if (!(page > 1 && items.length === 0)) {
        await writeJsonCache({
          redis,
          logger,
          key,
          value: response,
          ttlSeconds: ARTICLE_CACHE_TTL_SECONDS,
          timeoutMs: cacheTimeoutMs,
        });
      }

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
        related: relatedRows.map((relatedRow) => toPublishedCardFromSummaryRow(relatedRow, locale)),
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

    async adminList(query: AdminListArticlesQuery): Promise<AdminArticleListResponse> {
      const { rows, total } = await findAdminArticles(db, {
        status: query.status,
        q: query.q,
        page: query.page,
        size: query.size,
      });
      return {
        items: rows.map(toAdminListItem),
        page: query.page,
        size: query.size,
        total,
      };
    },

    async adminGetById(id: string): Promise<AdminArticleResponse> {
      const row = await findAdminArticleById(db, id);
      if (!row) {
        throw new AppError('NOT_FOUND', 'Article not found');
      }
      return { article: toAdminDetail(row) };
    },

    adminPreview(markdown: string): PreviewArticleResponse {
      return renderArticleMarkdown(markdown);
    },

    async adminCreate(
      input: CreateArticleBody,
      actor: AdminActorContext,
    ): Promise<AdminArticleResponse> {
      let created: AdminArticleRow;
      try {
        created = await withTx(db, async (tx) => {
          const existingId = await findActiveArticleIdBySlug(tx, input.slug);
          if (existingId) {
            throw new AppError('CONFLICT', 'Article slug already exists');
          }

          const relatedTopicId = await resolveTopicForCreate(
            tx,
            input.category,
            input.relatedTopicId,
          );
          const body = stripUndefinedI18n(input.body);
          const row = await insertArticle(tx, {
            slug: input.slug,
            category: input.category,
            relatedTopicId,
            title: stripUndefinedI18n(input.title),
            summary: stripUndefinedI18n(input.summary),
            body,
            authorName: input.authorName ?? ARTICLE_DEFAULT_AUTHOR,
            readingMinutes: computeReadingMinutes(body.uz),
            createdBy: actor.actorId,
          });

          await writeAudit(tx, {
            actorId: actor.actorId,
            action: 'article.create',
            entity: 'article',
            entityId: row.id,
            before: null,
            after: toAuditSnapshot(row),
            ip: actor.ip,
          });

          return row;
        });
      } catch (error) {
        if (isPgError(error, PG_ERROR.uniqueViolation, 'articles_slug_key')) {
          throw new AppError('CONFLICT', 'Article slug already exists');
        }
        throw error;
      }

      await afterWrite(created.slug);
      return { article: toAdminDetail(created) };
    },

    async adminUpdate(
      id: string,
      input: UpdateArticleBody,
      actor: AdminActorContext,
    ): Promise<AdminArticleResponse> {
      let result: { existing: AdminArticleRow; updated: AdminArticleRow };
      try {
        result = await withTx(db, async (tx) => {
          const existing = await findAdminArticleById(tx, id);
          if (!existing) {
            throw new AppError('NOT_FOUND', 'Article not found');
          }

          if (input.slug !== undefined && input.slug !== existing.slug) {
            if (existing.publishedAt !== null) {
              throw new AppError(
                'SLUG_LOCKED',
                'Article slug cannot be changed after first publish',
              );
            }
            const conflictId = await findActiveArticleIdBySlug(tx, input.slug);
            if (conflictId && conflictId !== existing.id) {
              throw new AppError('CONFLICT', 'Article slug already exists');
            }
          }

          if (input.relatedTopicId !== undefined && input.relatedTopicId !== null) {
            const exists = await topicExistsById(tx, input.relatedTopicId);
            if (!exists) {
              throw new AppError('VALIDATION_ERROR', 'Invalid related topic');
            }
          }

          const nextBody = input.body ? stripUndefinedI18n(input.body) : undefined;
          const nextTitle = input.title ? stripUndefinedI18n(input.title) : undefined;
          const nextSummary = input.summary ? stripUndefinedI18n(input.summary) : undefined;
          const readingMinutes = computeReadingMinutes((nextBody ?? existing.body).uz);

          const updated = await updateArticleById(tx, id, {
            ...(input.slug !== undefined ? { slug: input.slug } : {}),
            ...(input.category !== undefined ? { category: input.category } : {}),
            ...(input.relatedTopicId !== undefined ? { relatedTopicId: input.relatedTopicId } : {}),
            ...(nextTitle !== undefined ? { title: nextTitle } : {}),
            ...(nextSummary !== undefined ? { summary: nextSummary } : {}),
            ...(nextBody !== undefined ? { body: nextBody } : {}),
            ...(input.authorName !== undefined ? { authorName: input.authorName } : {}),
            readingMinutes,
            updatedAt: now(),
          });
          if (!updated) {
            throw new AppError('NOT_FOUND', 'Article not found');
          }

          await writeAudit(tx, {
            actorId: actor.actorId,
            action: 'article.update',
            entity: 'article',
            entityId: updated.id,
            before: toAuditSnapshot(existing),
            after: toAuditSnapshot(updated),
            ip: actor.ip,
          });

          return { existing, updated };
        });
      } catch (error) {
        if (isPgError(error, PG_ERROR.uniqueViolation, 'articles_slug_key')) {
          throw new AppError('CONFLICT', 'Article slug already exists');
        }
        throw error;
      }

      const oldSlug =
        result.updated.slug !== result.existing.slug ? result.existing.slug : undefined;
      await afterWrite(result.updated.slug, oldSlug);
      return { article: toAdminDetail(result.updated) };
    },

    async adminPublish(id: string, actor: AdminActorContext): Promise<AdminArticleResponse> {
      const updated = await withTx(db, async (tx) => {
        const existing = await findAdminArticleById(tx, id);
        if (!existing) {
          throw new AppError('NOT_FOUND', 'Article not found');
        }
        const timestamp = now();
        const row = await setArticlePublishState(tx, id, {
          status: 'published',
          publishedAt: existing.publishedAt ?? timestamp,
          updatedAt: timestamp,
        });
        if (!row) {
          throw new AppError('NOT_FOUND', 'Article not found');
        }

        await writeAudit(tx, {
          actorId: actor.actorId,
          action: 'article.publish',
          entity: 'article',
          entityId: row.id,
          before: toAuditSnapshot(existing),
          after: toAuditSnapshot(row),
          ip: actor.ip,
        });

        return row;
      });

      await afterWrite(updated.slug);
      return { article: toAdminDetail(updated) };
    },

    async adminUnpublish(id: string, actor: AdminActorContext): Promise<AdminArticleResponse> {
      const updated = await withTx(db, async (tx) => {
        const existing = await findAdminArticleById(tx, id);
        if (!existing) {
          throw new AppError('NOT_FOUND', 'Article not found');
        }
        const row = await setArticlePublishState(tx, id, {
          status: 'draft',
          updatedAt: now(),
        });
        if (!row) {
          throw new AppError('NOT_FOUND', 'Article not found');
        }

        await writeAudit(tx, {
          actorId: actor.actorId,
          action: 'article.unpublish',
          entity: 'article',
          entityId: row.id,
          before: toAuditSnapshot(existing),
          after: toAuditSnapshot(row),
          ip: actor.ip,
        });

        return row;
      });

      await afterWrite(updated.slug);
      return { article: toAdminDetail(updated) };
    },

    async adminDelete(id: string, actor: AdminActorContext): Promise<AdminDeleteArticleResponse> {
      const deleted = await withTx(db, async (tx) => {
        const existing = await findAdminArticleById(tx, id);
        if (!existing) {
          throw new AppError('NOT_FOUND', 'Article not found');
        }
        const row = await softDeleteArticleById(tx, id, now());
        if (!row) {
          throw new AppError('NOT_FOUND', 'Article not found');
        }

        await writeAudit(tx, {
          actorId: actor.actorId,
          action: 'article.delete',
          entity: 'article',
          entityId: row.id,
          before: toAuditSnapshot(existing),
          after: toAuditSnapshot(row),
          ip: actor.ip,
        });

        return row;
      });

      await afterWrite(deleted.slug);
      return { ok: true };
    },
  };
}
