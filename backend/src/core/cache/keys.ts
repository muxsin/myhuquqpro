import type { ArticleCategoryKey } from '../config/articles.js';
import type { AppLocale, ExamPoolPart } from '../config/constants.js';

export const CACHE_KEYS = {
  topicsList: 'mhp:topics:list',
  leaderboardTop10: 'mhp:progress:leaderboard:top10',
  videosAll: 'mhp:videos:all',
  lecturesAll: 'mhp:lectures:all',
  cheatsheetAll: 'mhp:cheatsheet:all',
  lawsAll: 'mhp:laws:all',
  legalEnglishAll: 'mhp:legal-english:all',
  consultingAll: 'mhp:consulting:all',
  shopList: 'mhp:shop:list',
  landingList: 'mhp:landing:list',
  siteTicker: 'mhp:site:ticker',
} as const;

export const CACHE_PREFIXES = {
  questionIds: 'mhp:questions:ids:',
  examPool: 'mhp:exams:pool:',
  articlesList: 'mhp:articles:list:',
  articlesSlug: 'mhp:articles:slug:',
  courseLectures: 'mhp:course:lectures:',
  landing: 'mhp:landing:',
  search: 'mhp:search:',
} as const;

export const CACHE_TTL = {
  topicsList: 3_600,
  questionIds: 600,
  examPool: 3_600,
  leaderboardTop10: 30,
  articles: 600,
  courseLectures: 3_600,
  content: 600,
  shopList: 3_600,
  landing: 3_600,
  siteTicker: 300,
  search: 60,
} as const;

export function questionIdsCacheKey(topicId: string, bank: string): string {
  return `${CACHE_PREFIXES.questionIds}${topicId}:${bank}`;
}

export function questionTopicsCacheKey(bank: string): string {
  return `${CACHE_PREFIXES.questionIds}all:${bank}:topics`;
}

export function examPoolCacheKey(part: ExamPoolPart): string {
  return `${CACHE_PREFIXES.examPool}${part}`;
}

export function articleListCacheKey(
  locale: AppLocale,
  category: ArticleCategoryKey | undefined,
  page: number,
  size: number,
): string {
  return `${CACHE_PREFIXES.articlesList}${locale}:${category ?? 'all'}:${page}:${size}`;
}

export function articleSlugCacheKey(locale: AppLocale, slug: string): string {
  return `${CACHE_PREFIXES.articlesSlug}${locale}:${slug}`;
}

export function courseLecturesCacheKey(topicId: string): string {
  return `${CACHE_PREFIXES.courseLectures}${topicId}`;
}

export function landingCacheKey(slug: string): string {
  return `${CACHE_PREFIXES.landing}${slug}`;
}

export function searchCacheKey(locale: AppLocale, normalizedQuery: string): string {
  return `${CACHE_PREFIXES.search}${locale}:${encodeURIComponent(normalizedQuery)}`;
}
