import { describe, expect, it } from 'vitest';
import {
  ARTICLE_CATEGORIES,
  ARTICLE_CATEGORY_KEYS,
  ARTICLE_FILTER_CHIPS,
  ARTICLE_JOURNAL_TITLE,
  ARTICLE_META_DESCRIPTION_MAX,
  ARTICLE_PAID_SERVICE_PRICE_UZS,
  ARTICLE_SLUG_MAX,
  ARTICLE_SLUG_RE,
  ARTICLES_CACHE_TAG,
  ARTICLES_FETCH_SIZE,
  ARTICLES_REVALIDATE_SECONDS,
  articleCacheTag,
  normalizeArticleCategoryFilter,
} from './index';

describe('article-categories config', () => {
  it('defines 11 category keys with metadata and 12 filter chips', () => {
    expect(ARTICLE_CATEGORY_KEYS).toHaveLength(11);
    expect(ARTICLE_FILTER_CHIPS).toHaveLength(12);
    expect(ARTICLE_FILTER_CHIPS[0]).toEqual({ key: 'all', labelKey: 'allCategory' });

    for (const key of ARTICLE_CATEGORY_KEYS) {
      const def = ARTICLE_CATEGORIES[key];
      expect(def.defaultRelatedTopicId.length).toBeGreaterThan(0);
      expect(def.icon.length).toBeGreaterThan(0);
      expect(def.labelKey).toBe(`categories.${key}`);
    }
  });

  it('normalizes valid and invalid category filter values', () => {
    expect(normalizeArticleCategoryFilter(undefined)).toBe('all');
    expect(normalizeArticleCategoryFilter(null)).toBe('all');
    expect(normalizeArticleCategoryFilter('')).toBe('all');
    expect(normalizeArticleCategoryFilter('unknown-category')).toBe('all');
    expect(normalizeArticleCategoryFilter('  KONSTITUTSIYA  ')).toBe('konstitutsiya');
    expect(normalizeArticleCategoryFilter(['oila-huquqi', 'jinoyat-huquqi'])).toBe('oila-huquqi');
  });

  it('exports article cache, slug, SEO and service constants', () => {
    expect(ARTICLE_SLUG_MAX).toBe(120);
    expect(ARTICLE_SLUG_RE.test('konstitutsiya-2026')).toBe(true);
    expect(ARTICLE_SLUG_RE.test('Bad_Slug')).toBe(false);
    expect(ARTICLES_REVALIDATE_SECONDS).toBe(3_600);
    expect(ARTICLES_CACHE_TAG).toBe('articles');
    expect(articleCacheTag('my-article')).toBe('article:my-article');
    expect(ARTICLE_META_DESCRIPTION_MAX).toBe(155);
    expect(ARTICLE_JOURNAL_TITLE).toBe('MyHuquqPro.uz');
    expect(ARTICLE_PAID_SERVICE_PRICE_UZS).toBe(149_000);
    expect(ARTICLES_FETCH_SIZE).toBe(50);
  });
});
