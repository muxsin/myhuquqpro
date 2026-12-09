import { z } from 'zod';

export const SEARCH_QUERY_MIN = 2;
export const SEARCH_QUERY_MAX = 100;

export const SEARCH_LIMITS = {
  questions: 5,
  cheatsheet: 4,
  laws: 4,
  articles: 3,
  terms: 4,
} as const;

export const SearchQuestionHitSchema = z.object({
  id: z.string().min(1),
  topicId: z.string().min(1),
  title: z.string().min(1),
  link: z.string().min(1),
});
export type SearchQuestionHit = z.infer<typeof SearchQuestionHitSchema>;

export const SearchCheatsheetHitSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  rule: z.string().min(1),
  link: z.string().min(1),
});
export type SearchCheatsheetHit = z.infer<typeof SearchCheatsheetHitSchema>;

export const SearchLawHitSchema = z.object({
  id: z.string().min(1),
  number: z.string().min(1),
  title: z.string().min(1),
  link: z.string().min(1),
});
export type SearchLawHit = z.infer<typeof SearchLawHitSchema>;

export const SearchArticleHitSchema = z.object({
  id: z.string().min(1),
  slug: z.string().min(1),
  title: z.string().min(1),
  summary: z.string().min(1),
  link: z.string().min(1),
});
export type SearchArticleHit = z.infer<typeof SearchArticleHitSchema>;

export const SearchTermHitSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  translation: z.string().min(1),
  category: z.string().min(1),
  link: z.string().min(1),
});
export type SearchTermHit = z.infer<typeof SearchTermHitSchema>;

export const SearchResponseSchema = z.object({
  questions: z.array(SearchQuestionHitSchema).max(SEARCH_LIMITS.questions),
  cheatsheet: z.array(SearchCheatsheetHitSchema).max(SEARCH_LIMITS.cheatsheet),
  laws: z.array(SearchLawHitSchema).max(SEARCH_LIMITS.laws),
  articles: z.array(SearchArticleHitSchema).max(SEARCH_LIMITS.articles),
  terms: z.array(SearchTermHitSchema).max(SEARCH_LIMITS.terms),
});
export type SearchResponse = z.infer<typeof SearchResponseSchema>;
