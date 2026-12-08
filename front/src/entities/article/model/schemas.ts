import { z } from 'zod';
import { ARTICLE_CATEGORY_KEYS, ARTICLES_FETCH_SIZE } from '@/shared/config';
import { LOCALES } from '@/shared/i18n';

export const ArticleLocaleSchema = z.enum(LOCALES);
export const ArticleCategorySchema = z.enum(ARTICLE_CATEGORY_KEYS);

export const ArticleTocItemSchema = z.object({
  id: z.string().min(1),
  text: z.string().min(1),
  level: z.union([z.literal(2), z.literal(3), z.literal(4)]),
});

export type ArticleTocItem = z.infer<typeof ArticleTocItemSchema>;

export const ArticleCardSchema = z.object({
  id: z.string().min(1),
  legacyId: z.string().min(1).nullable(),
  slug: z.string().min(1),
  category: z.string().min(1),
  relatedTopicId: z.string().min(1).nullable(),
  title: z.string().min(1),
  summary: z.string().min(1),
  authorName: z.string().min(1),
  publishedAt: z.string().nullable(),
  updatedAt: z.string(),
  readingMinutes: z.number().int().positive(),
  contentLocale: ArticleLocaleSchema,
});

export type ArticleCard = z.infer<typeof ArticleCardSchema>;

export const ArticleDetailSchema = ArticleCardSchema.extend({
  html: z.string(),
  toc: z.array(ArticleTocItemSchema),
});

export type ArticleDetail = z.infer<typeof ArticleDetailSchema>;

export const ArticleListResponseSchema = z.object({
  items: z.array(ArticleCardSchema),
  page: z.number().int().min(1),
  size: z.number().int().min(1).max(ARTICLES_FETCH_SIZE),
  total: z.number().int().nonnegative(),
});

export type ArticleListResponse = z.infer<typeof ArticleListResponseSchema>;

export const ArticleDetailResponseSchema = z.object({
  article: ArticleDetailSchema,
  related: z.array(ArticleCardSchema),
});

export type ArticleDetailResponse = z.infer<typeof ArticleDetailResponseSchema>;
