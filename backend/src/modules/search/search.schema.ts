import { z } from 'zod';
import {
  APP_LOCALES,
  SEARCH_LIMITS,
  SEARCH_QUERY_MAX,
  SEARCH_QUERY_MIN,
} from '../../core/config/constants.js';

export const searchLocaleSchema = z.enum(APP_LOCALES);

export const searchQuerySchema = z.object({
  q: z
    .string()
    .trim()
    .min(SEARCH_QUERY_MIN)
    .max(SEARCH_QUERY_MAX)
    .refine((v) => !v.includes('\0'), 'Invalid search query'),
  locale: searchLocaleSchema.optional(),
});
export type SearchQuery = z.infer<typeof searchQuerySchema>;

export const searchQuestionHitSchema = z.object({
  id: z.string().min(1),
  topicId: z.string().min(1),
  title: z.string().min(1),
  link: z.string().min(1),
});
export type SearchQuestionHit = z.infer<typeof searchQuestionHitSchema>;

export const searchCheatsheetHitSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  rule: z.string().min(1),
  link: z.string().min(1),
});
export type SearchCheatsheetHit = z.infer<typeof searchCheatsheetHitSchema>;

export const searchLawHitSchema = z.object({
  id: z.string().min(1),
  number: z.string().min(1),
  title: z.string().min(1),
  link: z.string().min(1),
});
export type SearchLawHit = z.infer<typeof searchLawHitSchema>;

export const searchArticleHitSchema = z.object({
  id: z.string().min(1),
  slug: z.string().min(1),
  title: z.string().min(1),
  summary: z.string().min(1),
  link: z.string().min(1),
});
export type SearchArticleHit = z.infer<typeof searchArticleHitSchema>;

export const searchTermHitSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  translation: z.string().min(1),
  category: z.string().min(1),
  link: z.string().min(1),
});
export type SearchTermHit = z.infer<typeof searchTermHitSchema>;

export const searchResponseSchema = z.object({
  questions: z.array(searchQuestionHitSchema).max(SEARCH_LIMITS.questions),
  cheatsheet: z.array(searchCheatsheetHitSchema).max(SEARCH_LIMITS.cheatsheet),
  laws: z.array(searchLawHitSchema).max(SEARCH_LIMITS.laws),
  articles: z.array(searchArticleHitSchema).max(SEARCH_LIMITS.articles),
  terms: z.array(searchTermHitSchema).max(SEARCH_LIMITS.terms),
});
export type SearchResponse = z.infer<typeof searchResponseSchema>;
