import { z } from 'zod';
import { ArticleTocItemSchema } from './schemas';

export const AdminArticleStatusSchema = z.enum(['draft', 'published']);
export type AdminArticleStatus = z.infer<typeof AdminArticleStatusSchema>;

const AdminI18nTextSchema = z.object({
  uz: z.string(),
  ru: z.string().optional(),
  en: z.string().optional(),
});

export type AdminI18nText = z.infer<typeof AdminI18nTextSchema>;

export const AdminArticleListItemSchema = z.object({
  id: z.string().min(1),
  legacyId: z.string().min(1).nullable(),
  slug: z.string().min(1),
  category: z.string().min(1),
  relatedTopicId: z.string().min(1).nullable(),
  title: AdminI18nTextSchema,
  summary: AdminI18nTextSchema,
  authorName: z.string().min(1),
  status: AdminArticleStatusSchema,
  publishedAt: z.string().nullable(),
  readingMinutes: z.number().int().positive(),
  slugLocked: z.boolean(),
  createdBy: z.string().min(1).nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export type AdminArticleListItem = z.infer<typeof AdminArticleListItemSchema>;

export const AdminArticleDetailSchema = AdminArticleListItemSchema.extend({
  body: AdminI18nTextSchema,
});

export type AdminArticleDetail = z.infer<typeof AdminArticleDetailSchema>;

export const AdminArticleListResponseSchema = z.object({
  items: z.array(AdminArticleListItemSchema),
  page: z.number().int().min(1),
  size: z.number().int().min(1),
  total: z.number().int().nonnegative(),
});

export type AdminArticleListResponse = z.infer<typeof AdminArticleListResponseSchema>;

export const AdminArticleResponseSchema = z.object({
  article: AdminArticleDetailSchema,
});

export const AdminDeleteArticleResponseSchema = z.object({
  ok: z.literal(true),
});

export const ArticlePreviewResponseSchema = z.object({
  html: z.string(),
  toc: z.array(ArticleTocItemSchema),
  readingMinutes: z.number().int().positive(),
});

export type ArticlePreviewResponse = z.infer<typeof ArticlePreviewResponseSchema>;

export type AdminArticleInput = {
  slug?: string | undefined;
  category: string;
  relatedTopicId: string | null;
  title: AdminI18nText;
  summary: AdminI18nText;
  body: AdminI18nText;
  authorName?: string | undefined;
};

export type AdminArticlesQuery = {
  status?: AdminArticleStatus | undefined;
  q?: string | undefined;
  page?: number | undefined;
  size?: number | undefined;
};
