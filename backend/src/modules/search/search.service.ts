import { createCache } from '../../core/cache/cache.js';
import { CACHE_TTL, searchCacheKey } from '../../core/cache/keys.js';
import type { RedisHandle } from '../../core/cache/redis.js';
import { APP_LOCALES, CACHE_OP_TIMEOUT_MS, DEFAULT_LOCALE } from '../../core/config/constants.js';
import type { AppLocale } from '../../core/config/constants.js';
import type { RootDatabase } from '../../core/db/tx.js';
import type { I18nText } from '../../core/db/types.js';
import type { Logger } from '../../core/logger/logger.js';
import { searchContent } from './search.repository.js';
import { searchResponseSchema } from './search.schema.js';
import type { SearchResponse } from './search.schema.js';

export type SearchServiceDeps = {
  db: RootDatabase;
  redis: RedisHandle | null;
  logger: Logger;
  cacheTimeoutMs?: number;
};

export type SearchService = {
  search: (q: string, locale: AppLocale) => Promise<SearchResponse>;
};

export function normalizeSearchText(input: string): string {
  return input
    .trim()
    .toLowerCase()
    .replace(/[\u02bb\u02bc\u2018\u2019`]/g, "'");
}

export function resolveSearchLocale(
  queryLocale: AppLocale | undefined,
  acceptLanguage: string | string[] | undefined,
): AppLocale {
  if (queryLocale) return queryLocale;
  if (typeof acceptLanguage !== 'string' || acceptLanguage.trim().length === 0) {
    return DEFAULT_LOCALE;
  }
  for (const part of acceptLanguage.split(',')) {
    const tag = part.split(';')[0]?.trim().toLowerCase() ?? '';
    for (const locale of APP_LOCALES) {
      if (tag === locale || tag.startsWith(`${locale}-`) || tag.startsWith(`${locale}_`)) {
        return locale;
      }
    }
  }
  return DEFAULT_LOCALE;
}

function pickLocalizedText(text: I18nText, locale: AppLocale): string {
  if (locale !== 'uz') {
    const candidate = text[locale]?.trim();
    if (candidate && candidate.length > 0) {
      return candidate;
    }
  }
  return text.uz;
}

export function createSearchService({
  db,
  redis,
  logger,
  cacheTimeoutMs = CACHE_OP_TIMEOUT_MS,
}: SearchServiceDeps): SearchService {
  const cache = createCache({ redis, logger, timeoutMs: cacheTimeoutMs });

  return {
    async search(q: string, locale: AppLocale): Promise<SearchResponse> {
      const normalized = normalizeSearchText(q);
      const key = searchCacheKey(locale, normalized);

      return cache.getOrSet({
        key,
        ttlSeconds: CACHE_TTL.search,
        schema: searchResponseSchema,
        fn: async () => {
          const rows = await searchContent(db, normalized);
          return {
            questions: rows.questions.map((row) => ({
              id: row.id,
              topicId: row.topicId,
              title: pickLocalizedText(row.text, locale),
              link: `/testlar/${row.topicId}`,
            })),
            cheatsheet: rows.cheatsheet.map((row) => ({
              id: row.id,
              title: `${pickLocalizedText(row.topic, locale)} — ${pickLocalizedText(row.metric, locale)}`,
              rule: pickLocalizedText(row.rule, locale),
              link: `/shpargalka#cs-${row.position}`,
            })),
            laws: rows.laws.map((row) => ({
              id: row.id,
              number: row.number,
              title: pickLocalizedText(row.title, locale),
              link: `/maslahat#law-${row.position}`,
            })),
            articles: rows.articles.map((row) => ({
              id: row.id,
              slug: row.slug,
              title: pickLocalizedText(row.title, locale),
              summary: pickLocalizedText(row.summary, locale),
              link: `/maqolalar/${row.slug}`,
            })),
            terms: rows.terms.map((row) => ({
              id: row.id,
              title: row.en,
              translation: pickLocalizedText(row.translation, locale),
              category: row.category,
              link: `/legal-english#${row.id}`,
            })),
          };
        },
      });
    },
  };
}
