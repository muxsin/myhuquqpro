import { z } from 'zod';
import {
  ARTICLE_CATEGORY_KEYS,
  ARTICLE_PAGE_SIZE_DEFAULT,
  ARTICLE_PAGE_SIZE_MAX,
} from '../../core/config/articles.js';
import { APP_LOCALES } from '../../core/config/constants.js';

export const articleLocaleSchema = z.enum(APP_LOCALES);
export const articleCategorySchema = z.enum(ARTICLE_CATEGORY_KEYS);

export const listArticlesQuerySchema = z.object({
  category: articleCategorySchema.optional(),
  page: z.coerce.number().int().min(1).default(1),
  size: z.coerce
    .number()
    .int()
    .min(1)
    .max(ARTICLE_PAGE_SIZE_MAX)
    .default(ARTICLE_PAGE_SIZE_DEFAULT),
  locale: articleLocaleSchema.optional(),
});
export type ListArticlesQuery = z.infer<typeof listArticlesQuerySchema>;

export const articleDetailQuerySchema = z.object({
  locale: articleLocaleSchema.optional(),
});
export type ArticleDetailQuery = z.infer<typeof articleDetailQuerySchema>;

export const articleTocItemSchema = z.object({
  id: z.string().min(1),
  text: z.string().min(1),
  level: z.union([z.literal(2), z.literal(3), z.literal(4)]),
});

export const articleCardSchema = z.object({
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
  contentLocale: articleLocaleSchema,
});
export type ArticleCardDto = z.infer<typeof articleCardSchema>;

export const articleDetailSchema = articleCardSchema.extend({
  html: z.string(),
  toc: z.array(articleTocItemSchema),
});
export type ArticleDetailDto = z.infer<typeof articleDetailSchema>;

export const articleListResponseSchema = z.object({
  items: z.array(articleCardSchema),
  page: z.number().int().min(1),
  size: z.number().int().min(1).max(ARTICLE_PAGE_SIZE_MAX),
  total: z.number().int().nonnegative(),
});
export type ArticleListResponse = z.infer<typeof articleListResponseSchema>;

export const articleDetailResponseSchema = z.object({
  article: articleDetailSchema,
  related: z.array(articleCardSchema),
});
export type ArticleDetailResponse = z.infer<typeof articleDetailResponseSchema>;
