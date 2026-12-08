import { describe, expect, it } from 'vitest';
import {
  ARTICLE_CATEGORIES,
  ARTICLE_CATEGORY_KEYS,
  ARTICLE_LEGACY_CATEGORY_MAP,
  ARTICLE_SLUG_RE,
} from './articles.js';

describe('article config', () => {
  it('defines all 11 categories with valid labels and defaultRelatedTopicId', () => {
    expect(ARTICLE_CATEGORY_KEYS).toHaveLength(11);
    expect(new Set(ARTICLE_CATEGORY_KEYS).size).toBe(11);
    expect(Object.keys(ARTICLE_CATEGORIES)).toEqual([...ARTICLE_CATEGORY_KEYS]);

    for (const key of ARTICLE_CATEGORY_KEYS) {
      const entry = ARTICLE_CATEGORIES[key];
      expect(entry.defaultRelatedTopicId.length).toBeGreaterThan(0);
      expect(entry.labels.uz.length).toBeGreaterThan(0);
      expect(entry.labels.ru.length).toBeGreaterThan(0);
      expect(entry.labels.en.length).toBeGreaterThan(0);
      expect(entry.labels.uz).not.toContain("'");
    }
  });

  it('maps every legacy category label to a valid category key', () => {
    for (const key of ARTICLE_CATEGORY_KEYS) {
      expect(ARTICLE_LEGACY_CATEGORY_MAP[ARTICLE_CATEGORIES[key].labels.uz]).toBe(key);
    }
    expect(ARTICLE_LEGACY_CATEGORY_MAP["Ma'muriy huquq"]).toBe('mamuriy-huquq');
  });

  it('validates slugs with ARTICLE_SLUG_RE', () => {
    expect(ARTICLE_SLUG_RE.test('konstitutsiya-asoslari')).toBe(true);
    expect(ARTICLE_SLUG_RE.test('article-1')).toBe(true);
    expect(ARTICLE_SLUG_RE.test('Invalid')).toBe(false);
    expect(ARTICLE_SLUG_RE.test('-leading')).toBe(false);
    expect(ARTICLE_SLUG_RE.test('trailing-')).toBe(false);
    expect(ARTICLE_SLUG_RE.test('double--dash')).toBe(false);
  });
});
