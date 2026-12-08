import { and, count, desc, eq, isNull, ne } from 'drizzle-orm';
import { articles } from '../../core/db/schema/content.js';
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

export type ListPublishedArticlesParams = {
  category?: string | undefined;
  page: number;
  size: number;
};

export type ListPublishedArticlesResult = {
  rows: PublishedArticleRow[];
  total: number;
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
    .select(publishedArticleColumns)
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
): Promise<PublishedArticleRow[]> {
  return executor
    .select(publishedArticleColumns)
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
