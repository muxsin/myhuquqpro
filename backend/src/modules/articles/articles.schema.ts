import { z } from 'zod';
import {
  ARTICLE_AUTHOR_MAX,
  ARTICLE_BODY_MAX,
  ARTICLE_CATEGORY_KEYS,
  ARTICLE_PAGE_SIZE_DEFAULT,
  ARTICLE_PAGE_SIZE_MAX,
  ARTICLE_SLUG_MAX,
  ARTICLE_SLUG_RE,
  ARTICLE_SUMMARY_MAX,
  ARTICLE_SUMMARY_MIN,
  ARTICLE_TITLE_MAX,
  ARTICLE_TITLE_MIN,
} from '../../core/config/articles.js';
import { APP_LOCALES } from '../../core/config/constants.js';
import { i18nTextSchema } from '../../core/db/types.js';

export const articleLocaleSchema = z.enum(APP_LOCALES);
export const articleCategorySchema = z.enum(ARTICLE_CATEGORY_KEYS);
export const articleStatusSchema = z.enum(['draft', 'published']);

export const listArticlesQuerySchema = z.object({
  category: articleCategorySchema.optional(),
  page: z.coerce.number().int().min(1).max(10_000).default(1),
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

const emptyToUndefined = (value: unknown): unknown =>
  typeof value === 'string' && value.trim() === '' ? undefined : value;

const optionalLocalizedField = (max: number) =>
  z.preprocess(emptyToUndefined, z.string().trim().min(1).max(max).optional());

const adminI18nFieldSchema = (minUz: number, max: number) =>
  z.object({
    uz: z.string().trim().min(minUz).max(max),
    ru: optionalLocalizedField(max),
    en: optionalLocalizedField(max),
  });

export const articleIdParamsSchema = z.object({
  id: z.uuid(),
});
export type ArticleIdParams = z.infer<typeof articleIdParamsSchema>;

export const adminListArticlesQuerySchema = z.object({
  status: articleStatusSchema.optional(),
  q: z.preprocess(emptyToUndefined, z.string().trim().min(1).max(120).optional()),
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  size: z.coerce
    .number()
    .int()
    .min(1)
    .max(ARTICLE_PAGE_SIZE_MAX)
    .default(ARTICLE_PAGE_SIZE_DEFAULT),
});
export type AdminListArticlesQuery = z.infer<typeof adminListArticlesQuerySchema>;

export const previewArticleBodySchema = z.object({
  markdown: z.string().max(ARTICLE_BODY_MAX),
});
export type PreviewArticleBody = z.infer<typeof previewArticleBodySchema>;

export const previewArticleResponseSchema = z.object({
  html: z.string(),
  toc: z.array(articleTocItemSchema),
  readingMinutes: z.number().int().positive(),
});
export type PreviewArticleResponse = z.infer<typeof previewArticleResponseSchema>;

export const createArticleBodySchema = z.object({
  slug: z.string().trim().min(1).max(ARTICLE_SLUG_MAX).regex(ARTICLE_SLUG_RE),
  category: articleCategorySchema,
  relatedTopicId: z.preprocess(
    emptyToUndefined,
    z.string().trim().min(1).max(64).nullable().optional(),
  ),
  title: adminI18nFieldSchema(ARTICLE_TITLE_MIN, ARTICLE_TITLE_MAX),
  summary: adminI18nFieldSchema(ARTICLE_SUMMARY_MIN, ARTICLE_SUMMARY_MAX),
  body: adminI18nFieldSchema(1, ARTICLE_BODY_MAX),
  authorName: z.preprocess(
    emptyToUndefined,
    z.string().trim().min(1).max(ARTICLE_AUTHOR_MAX).optional(),
  ),
});
export type CreateArticleBody = z.infer<typeof createArticleBodySchema>;

export const updateArticleBodySchema = createArticleBodySchema
  .partial()
  .strict()
  .refine((data) => Object.values(data).some((value) => value !== undefined), {
    error: 'At least one field must be provided',
  });
export type UpdateArticleBody = z.infer<typeof updateArticleBodySchema>;

export const adminArticleListItemSchema = z.object({
  id: z.string().min(1),
  legacyId: z.string().min(1).nullable(),
  slug: z.string().min(1),
  category: z.string().min(1),
  relatedTopicId: z.string().min(1).nullable(),
  title: i18nTextSchema,
  summary: i18nTextSchema,
  authorName: z.string().min(1),
  status: articleStatusSchema,
  publishedAt: z.string().nullable(),
  readingMinutes: z.number().int().positive(),
  slugLocked: z.boolean(),
  createdBy: z.string().min(1).nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type AdminArticleListItemDto = z.infer<typeof adminArticleListItemSchema>;

export const adminArticleDetailSchema = adminArticleListItemSchema.extend({
  body: i18nTextSchema,
});
export type AdminArticleDetailDto = z.infer<typeof adminArticleDetailSchema>;

export const adminArticleListResponseSchema = z.object({
  items: z.array(adminArticleListItemSchema),
  page: z.number().int().min(1),
  size: z.number().int().min(1).max(ARTICLE_PAGE_SIZE_MAX),
  total: z.number().int().nonnegative(),
});
export type AdminArticleListResponse = z.infer<typeof adminArticleListResponseSchema>;

export const adminArticleResponseSchema = z.object({
  article: adminArticleDetailSchema,
});
export type AdminArticleResponse = z.infer<typeof adminArticleResponseSchema>;

export const adminDeleteArticleResponseSchema = z.object({
  ok: z.literal(true),
});
export type AdminDeleteArticleResponse = z.infer<typeof adminDeleteArticleResponseSchema>;
