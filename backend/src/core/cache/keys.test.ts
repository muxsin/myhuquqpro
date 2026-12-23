import { describe, expect, it } from 'vitest';
import { DUEL_LIVE_STATE_KEY_PREFIX } from '../config/duels.js';
import {
  articleListCacheKey,
  articleSlugCacheKey,
  CACHE_KEYS,
  CACHE_PREFIXES,
  CACHE_TTL,
  courseLecturesCacheKey,
  examPoolCacheKey,
  landingCacheKey,
  questionIdsCacheKey,
  questionTopicsCacheKey,
  searchCacheKey,
} from './keys.js';

describe('cache keys', () => {
  it('uses mhp: namespace and positive TTLs without touching duel keys', () => {
    for (const key of Object.values(CACHE_KEYS)) {
      expect(key.startsWith('mhp:')).toBe(true);
      expect(key.startsWith(DUEL_LIVE_STATE_KEY_PREFIX)).toBe(false);
    }
    for (const prefix of Object.values(CACHE_PREFIXES)) {
      expect(prefix.startsWith('mhp:')).toBe(true);
      expect(prefix.endsWith(':')).toBe(true);
      expect(prefix.startsWith(DUEL_LIVE_STATE_KEY_PREFIX)).toBe(false);
    }
    for (const ttl of Object.values(CACHE_TTL)) {
      expect(ttl).toBeGreaterThan(0);
    }
  });

  it('builds stable domain keys', () => {
    expect(questionIdsCacheKey('konstitutsiya', 'practice')).toBe(
      'mhp:questions:ids:konstitutsiya:practice',
    );
    expect(questionTopicsCacheKey('practice')).toBe('mhp:questions:ids:all:practice:topics');
    expect(examPoolCacheKey('y1')).toBe('mhp:exams:pool:y1');
    expect(articleListCacheKey('uz', undefined, 1, 20)).toBe('mhp:articles:list:uz:all:1:20');
    expect(articleListCacheKey('ru', 'mehnat-huquqi', 2, 10)).toBe(
      'mhp:articles:list:ru:mehnat-huquqi:2:10',
    );
    expect(articleSlugCacheKey('en', 'my-slug')).toBe('mhp:articles:slug:en:my-slug');
    expect(courseLecturesCacheKey('oila')).toBe('mhp:course:lectures:oila');
    expect(landingCacheKey('huquq-milliy-sertifikat')).toBe('mhp:landing:huquq-milliy-sertifikat');
    expect(searchCacheKey('uz', 'mehnat huquqi')).toBe('mhp:search:uz:mehnat%20huquqi');
  });
});
