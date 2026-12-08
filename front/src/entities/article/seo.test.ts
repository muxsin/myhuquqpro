import { describe, expect, it } from 'vitest';
import {
  buildArticleCanonicalUrl,
  buildArticleHreflangs,
  buildArticleJsonLd,
  formatHighwireDate,
  serializeJsonLd,
  truncateMetaDescription,
  type ArticleDetail,
} from './index';

const sampleArticle: ArticleDetail = {
  id: 'art-1',
  legacyId: 'art1',
  slug: 'konstitutsiya-asoslari',
  category: 'konstitutsiya',
  relatedTopicId: 'konstitutsiya',
  title: 'Konstitutsiya asoslari',
  summary: "O'zbekiston Respublikasi Konstitutsiyasining asosiy qoidalari va tamoyillari.",
  authorName: 'Nodirbek Jalilov',
  publishedAt: '2026-02-15T10:00:00.000Z',
  updatedAt: '2026-02-16T10:00:00.000Z',
  readingMinutes: 5,
  contentLocale: 'uz',
  html: '<h2 id="kirish">Kirish</h2><p>Matn</p>',
  toc: [{ id: 'kirish', text: 'Kirish', level: 2 }],
};

describe('entities/article seo helpers', () => {
  it('truncates meta description cleanly to max 155 characters', () => {
    const short = 'Qisqa tavsif.';
    expect(truncateMetaDescription(short)).toBe(short);

    const long =
      'Oʻzbekiston Respublikasi Konstitutsiyasi davlat va jamiyat hayotining asosiy huquqiy poydevori hisoblanadi hamda fuqarolarning huquq va erkinliklarini kafolatlaydi.';
    const truncated = truncateMetaDescription(long);
    expect(truncated.length).toBeLessThanOrEqual(155);
    expect(truncated.endsWith('…')).toBe(true);
  });

  it('formats Highwire publication date in YYYY/MM/DD', () => {
    expect(formatHighwireDate('2026-02-15T10:00:00.000Z')).toBe('2026/02/15');
    expect(formatHighwireDate(null)).toBe('');
    expect(formatHighwireDate('not-a-date')).toBe('');
  });

  it('builds canonical URLs and hreflangs with unprefixed uz', () => {
    expect(buildArticleCanonicalUrl('konstitutsiya-asoslari', 'uz')).toBe(
      'https://myhuquqpro.uz/maqolalar/konstitutsiya-asoslari',
    );
    expect(buildArticleCanonicalUrl('konstitutsiya-asoslari', 'ru')).toBe(
      'https://myhuquqpro.uz/ru/maqolalar/konstitutsiya-asoslari',
    );
    expect(buildArticleCanonicalUrl('konstitutsiya-asoslari', 'en')).toBe(
      'https://myhuquqpro.uz/en/maqolalar/konstitutsiya-asoslari',
    );

    expect(buildArticleHreflangs('konstitutsiya-asoslari')).toEqual({
      uz: 'https://myhuquqpro.uz/maqolalar/konstitutsiya-asoslari',
      ru: 'https://myhuquqpro.uz/ru/maqolalar/konstitutsiya-asoslari',
      en: 'https://myhuquqpro.uz/en/maqolalar/konstitutsiya-asoslari',
      'x-default': 'https://myhuquqpro.uz/maqolalar/konstitutsiya-asoslari',
    });
  });

  it('builds ScholarlyArticle + BreadcrumbList JSON-LD and escapes <', () => {
    const jsonLd = buildArticleJsonLd({
      article: {
        ...sampleArticle,
        title: 'Test <script>alert(1)</script>',
      },
      locale: 'uz',
      homeLabel: 'Bosh sahifa',
      articlesLabel: 'Maqolalar',
    });

    expect(jsonLd['@graph']).toHaveLength(2);
    expect(jsonLd['@graph'][0]).toMatchObject({
      '@type': 'ScholarlyArticle',
      author: { '@type': 'Person', name: 'Nodirbek Jalilov' },
      isPartOf: { '@type': 'Periodical', name: 'MyHuquqPro.uz' },
    });
    expect(jsonLd['@graph'][1]).toMatchObject({
      '@type': 'BreadcrumbList',
    });

    const serialized = serializeJsonLd(jsonLd);
    expect(serialized).not.toContain('<');
    expect(serialized).toContain('\\u003cscript>');
  });
});
