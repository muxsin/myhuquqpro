import { describe, expect, it } from 'vitest';
import { REVALIDATE_ENTITIES, revalidationTags } from './tags.js';

describe('revalidationTags', () => {
  it('maps every entity to its tags', () => {
    expect(revalidationTags('article', { slug: 'a', previousSlug: 'b' })).toEqual([
      'articles',
      'article:a',
      'article:b',
      'sitemap',
    ]);
    expect(revalidationTags('article', { slug: 'a', previousSlug: 'a' })).toEqual([
      'articles',
      'article:a',
      'sitemap',
    ]);
    expect(revalidationTags('video')).toEqual(['videos']);
    expect(revalidationTags('lecture')).toEqual(['lectures']);
    expect(revalidationTags('cheatsheet')).toEqual(['cheatsheet']);
    expect(revalidationTags('laws')).toEqual(['laws']);
    expect(revalidationTags('legalTerm')).toEqual(['legal-english']);
    expect(revalidationTags('collocation')).toEqual(['legal-english']);
    expect(revalidationTags('case')).toEqual(['consulting']);
    expect(revalidationTags('topic')).toEqual(['topics']);
    expect(revalidationTags('landing', { slug: 'about' })).toEqual(['landing:about', 'sitemap']);
    expect(revalidationTags('shop')).toEqual(['shop']);
    expect(revalidationTags('ticker')).toEqual(['ticker']);
  });

  it('covers every declared entity', () => {
    for (const entity of REVALIDATE_ENTITIES) {
      expect(revalidationTags(entity, { slug: 'x' }).length).toBeGreaterThan(0);
    }
  });
});
