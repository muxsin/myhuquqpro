import { and, count, desc, eq, ilike, isNull, ne, or, sql } from 'drizzle-orm';
import { articles, topics } from '../../core/db/schema/content.js';
import type { Article } from '../../core/db/schema/content.js';
import type { Executor } from '../../core/db/tx.js';
import type { I18nText } from '../../core/db/types.js';

export type PublishedArticleRow = {
  id: string;
  legacyId: string | null;
  slug: string;
  category: string;
  relatedTopicId: string | null;
  title: I18nText;
  summary: I18nText;
  body: I18nText;
  authorName: string;
  publishedAt: Date | null;
  updatedAt: Date;
  readingMinutes: number;
};

export type PublishedArticleCardRow = Omit<PublishedArticleRow, 'body'> & {
  hasRuBody: boolean;
  hasEnBody: boolean;
};

export type AdminArticleRow = Article;

export type AdminArticleListRow = Omit<Article, 'body' | 'deletedAt'>;

export type ListPublishedArticlesParams = {
  category?: string | undefined;
  page: number;
  size: number;
};

export type ListPublishedArticlesResult = {
  rows: PublishedArticleCardRow[];
  total: number;
};

export type ListAdminArticlesParams = {
  status?: 'draft' | 'published' | undefined;
  q?: string | undefined;
  page: number;
  size: number;
};

export type ListAdminArticlesResult = {
  rows: AdminArticleListRow[];
  total: number;
};

export type InsertArticleValues = {
  slug: string;
  category: string;
  relatedTopicId: string | null;
  title: I18nText;
  summary: I18nText;
  body: I18nText;
  authorName: string;
  readingMinutes: number;
  createdBy: string;
};

export type UpdateArticleValues = {
  slug?: string | undefined;
  category?: string | undefined;
  relatedTopicId?: string | null | undefined;
  title?: I18nText | undefined;
  summary?: I18nText | undefined;
  body?: I18nText | undefined;
  authorName?: string | undefined;
  readingMinutes?: number | undefined;
  updatedAt: Date;
};

const publishedArticleCardColumns = {
  id: articles.id,
  legacyId: articles.legacyId,
  slug: articles.slug,
  category: articles.category,
  relatedTopicId: articles.relatedTopicId,
  title: articles.title,
  summary: articles.summary,
  hasRuBody: sql<boolean>`nullif(btrim(${articles.body}->>'ru'), '') is not null`,
  hasEnBody: sql<boolean>`nullif(btrim(${articles.body}->>'en'), '') is not null`,
  authorName: articles.authorName,
  publishedAt: articles.publishedAt,
  updatedAt: articles.updatedAt,
  readingMinutes: articles.readingMinutes,
};

const publishedArticleColumns = {
  id: articles.id,
  legacyId: articles.legacyId,
  slug: articles.slug,
  category: articles.category,
  relatedTopicId: articles.relatedTopicId,
  title: articles.title,
  summary: articles.summary,
  body: articles.body,
  authorName: articles.authorName,
  publishedAt: articles.publishedAt,
  updatedAt: articles.updatedAt,
  readingMinutes: articles.readingMinutes,
};

const adminArticleListColumns = {
  id: articles.id,
  legacyId: articles.legacyId,
  slug: articles.slug,
  category: articles.category,
  relatedTopicId: articles.relatedTopicId,
  title: articles.title,
  summary: articles.summary,
  authorName: articles.authorName,
  status: articles.status,
  publishedAt: articles.publishedAt,
  readingMinutes: articles.readingMinutes,
  createdBy: articles.createdBy,
  createdAt: articles.createdAt,
  updatedAt: articles.updatedAt,
};

function escapeLike(input: string): string {
  return input.replace(/[\\%_]/g, '\\$&');
}

export async function findPublishedArticles(
  executor: Executor,
  params: ListPublishedArticlesParams,
): Promise<ListPublishedArticlesResult> {
  const baseWhere = and(
    eq(articles.status, 'published'),
    isNull(articles.deletedAt),
    params.category ? eq(articles.category, params.category) : undefined,
  );

  const [countRow] = await executor.select({ total: count() }).from(articles).where(baseWhere);

  const rows = await executor
    .select(publishedArticleCardColumns)
    .from(articles)
    .where(baseWhere)
    .orderBy(desc(articles.publishedAt), desc(articles.id))
    .limit(params.size)
    .offset((params.page - 1) * params.size);

  return {
    rows,
    total: countRow?.total ?? 0,
  };
}

export async function findPublishedArticleBySlug(
  executor: Executor,
  slug: string,
): Promise<PublishedArticleRow | undefined> {
  const [row] = await executor
    .select(publishedArticleColumns)
    .from(articles)
    .where(
      and(eq(articles.slug, slug), eq(articles.status, 'published'), isNull(articles.deletedAt)),
    )
    .limit(1);
  return row;
}

export async function findRelatedPublishedArticles(
  executor: Executor,
  params: { category: string; excludeId: string; limit: number },
): Promise<PublishedArticleCardRow[]> {
  return executor
    .select(publishedArticleCardColumns)
    .from(articles)
    .where(
      and(
        eq(articles.category, params.category),
        eq(articles.status, 'published'),
        isNull(articles.deletedAt),
        ne(articles.id, params.excludeId),
      ),
    )
    .orderBy(desc(articles.publishedAt), desc(articles.id))
    .limit(params.limit);
}

export async function findAdminArticles(
  executor: Executor,
  params: ListAdminArticlesParams,
): Promise<ListAdminArticlesResult> {
  const searchPattern = params.q ? `%${escapeLike(params.q)}%` : undefined;
  const searchClause = searchPattern
    ? or(
        ilike(articles.slug, searchPattern),
        ilike(articles.authorName, searchPattern),
        sql`${articles.title}->>'uz' ilike ${searchPattern} escape '\\'`,
        sql`${articles.title}->>'ru' ilike ${searchPattern} escape '\\'`,
        sql`${articles.title}->>'en' ilike ${searchPattern} escape '\\'`,
        sql`${articles.summary}->>'uz' ilike ${searchPattern} escape '\\'`,
        sql`${articles.summary}->>'ru' ilike ${searchPattern} escape '\\'`,
        sql`${articles.summary}->>'en' ilike ${searchPattern} escape '\\'`,
      )
    : undefined;

  const baseWhere = and(
    isNull(articles.deletedAt),
    params.status ? eq(articles.status, params.status) : undefined,
    searchClause,
  );

  const [countRow] = await executor.select({ total: count() }).from(articles).where(baseWhere);

  const rows = await executor
    .select(adminArticleListColumns)
    .from(articles)
    .where(baseWhere)
    .orderBy(desc(articles.updatedAt), desc(articles.id))
    .limit(params.size)
    .offset((params.page - 1) * params.size);

  return {
    rows,
    total: countRow?.total ?? 0,
  };
}

export async function findAdminArticleById(
  executor: Executor,
  id: string,
): Promise<AdminArticleRow | undefined> {
  const [row] = await executor
    .select()
    .from(articles)
    .where(and(eq(articles.id, id), isNull(articles.deletedAt)))
    .limit(1);
  return row;
}

export async function findActiveArticleIdBySlug(
  executor: Executor,
  slug: string,
): Promise<string | undefined> {
  const [row] = await executor
    .select({ id: articles.id })
    .from(articles)
    .where(and(eq(articles.slug, slug), isNull(articles.deletedAt)))
    .limit(1);
  return row?.id;
}

export async function topicExistsById(executor: Executor, topicId: string): Promise<boolean> {
  const [row] = await executor
    .select({ id: topics.id })
    .from(topics)
    .where(eq(topics.id, topicId))
    .limit(1);
  return row !== undefined;
}

export async function insertArticle(
  executor: Executor,
  values: InsertArticleValues,
): Promise<AdminArticleRow> {
  const [row] = await executor
    .insert(articles)
    .values({
      slug: values.slug,
      category: values.category,
      relatedTopicId: values.relatedTopicId,
      title: values.title,
      summary: values.summary,
      body: values.body,
      authorName: values.authorName,
      status: 'draft',
      publishedAt: null,
      readingMinutes: values.readingMinutes,
      createdBy: values.createdBy,
    })
    .returning();
  if (!row) {
    throw new Error('Failed to insert article');
  }
  return row;
}

export async function updateArticleById(
  executor: Executor,
  id: string,
  values: UpdateArticleValues,
): Promise<AdminArticleRow | undefined> {
  const [row] = await executor
    .update(articles)
    .set(values)
    .where(and(eq(articles.id, id), isNull(articles.deletedAt)))
    .returning();
  return row;
}

export async function setArticlePublishState(
  executor: Executor,
  id: string,
  values: { status: 'draft' | 'published'; publishedAt?: Date | null | undefined; updatedAt: Date },
): Promise<AdminArticleRow | undefined> {
  const [row] = await executor
    .update(articles)
    .set({
      status: values.status,
      ...(values.publishedAt !== undefined ? { publishedAt: values.publishedAt } : {}),
      updatedAt: values.updatedAt,
    })
    .where(and(eq(articles.id, id), isNull(articles.deletedAt)))
    .returning();
  return row;
}

export async function softDeleteArticleById(
  executor: Executor,
  id: string,
  deletedAt: Date,
): Promise<AdminArticleRow | undefined> {
  const [row] = await executor
    .update(articles)
    .set({ deletedAt, updatedAt: deletedAt })
    .where(and(eq(articles.id, id), isNull(articles.deletedAt)))
    .returning();
  return row;
}
