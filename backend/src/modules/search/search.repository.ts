import { and, asc, desc, eq, isNotNull, isNull, sql } from 'drizzle-orm';
import { SEARCH_LIMITS } from '../../core/config/constants.js';
import {
  articles,
  cheatsheetItems,
  laws,
  legalTerms,
  questions,
} from '../../core/db/schema/content.js';
import type { Executor } from '../../core/db/tx.js';
import type { I18nText } from '../../core/db/types.js';

export type SearchQuestionRow = {
  id: string;
  topicId: string;
  text: I18nText;
};

export type SearchCheatsheetRow = {
  id: string;
  position: number;
  topic: I18nText;
  metric: I18nText;
  rule: I18nText;
};

export type SearchLawRow = {
  id: string;
  position: number;
  number: string;
  title: I18nText;
};

export type SearchArticleRow = {
  id: string;
  slug: string;
  title: I18nText;
  summary: I18nText;
};

export type SearchTermRow = {
  id: string;
  en: string;
  translation: I18nText;
  category: string;
};

export type SearchRepositoryResult = {
  questions: SearchQuestionRow[];
  cheatsheet: SearchCheatsheetRow[];
  laws: SearchLawRow[];
  articles: SearchArticleRow[];
  terms: SearchTermRow[];
};

export function escapeLike(input: string): string {
  return input.replace(/[\\%_]/g, '\\$&');
}

export async function searchContent(
  executor: Executor,
  normalizedQuery: string,
): Promise<SearchRepositoryResult> {
  const likePattern = `%${escapeLike(normalizedQuery)}%`;

  const questionExpr = sql`public.mhp_normalize(coalesce(${questions.text}->>'uz', '') || ' ' || coalesce(${questions.text}->>'ru', '') || ' ' || coalesce(${questions.text}->>'en', ''))`;
  const cheatsheetExpr = sql`public.mhp_normalize(coalesce(${cheatsheetItems.topic}->>'uz', '') || ' ' || coalesce(${cheatsheetItems.topic}->>'ru', '') || ' ' || coalesce(${cheatsheetItems.topic}->>'en', '') || ' ' || coalesce(${cheatsheetItems.metric}->>'uz', '') || ' ' || coalesce(${cheatsheetItems.metric}->>'ru', '') || ' ' || coalesce(${cheatsheetItems.metric}->>'en', '') || ' ' || coalesce(${cheatsheetItems.rule}->>'uz', '') || ' ' || coalesce(${cheatsheetItems.rule}->>'ru', '') || ' ' || coalesce(${cheatsheetItems.rule}->>'en', ''))`;
  const lawExpr = sql`public.mhp_normalize(coalesce(${laws.number}, '') || ' ' || coalesce(${laws.title}->>'uz', '') || ' ' || coalesce(${laws.title}->>'ru', '') || ' ' || coalesce(${laws.title}->>'en', ''))`;
  const articleExpr = sql`public.mhp_normalize(coalesce(${articles.title}->>'uz', '') || ' ' || coalesce(${articles.title}->>'ru', '') || ' ' || coalesce(${articles.title}->>'en', '') || ' ' || coalesce(${articles.summary}->>'uz', '') || ' ' || coalesce(${articles.summary}->>'ru', '') || ' ' || coalesce(${articles.summary}->>'en', '') || ' ' || coalesce(${articles.body}->>'uz', '') || ' ' || coalesce(${articles.body}->>'ru', '') || ' ' || coalesce(${articles.body}->>'en', ''))`;
  const termExpr = sql`public.mhp_normalize(coalesce(${legalTerms.en}, '') || ' ' || coalesce(${legalTerms.translation}->>'uz', '') || ' ' || coalesce(${legalTerms.translation}->>'ru', '') || ' ' || coalesce(${legalTerms.translation}->>'en', '') || ' ' || coalesce(${legalTerms.category}, ''))`;

  const [questionRows, cheatsheetRows, lawRows, articleRows, termRows] = await Promise.all([
    executor
      .select({
        id: questions.id,
        topicId: questions.topicId,
        text: questions.text,
      })
      .from(questions)
      .where(
        and(
          eq(questions.bank, 'practice'),
          eq(questions.isActive, true),
          isNull(questions.deletedAt),
          isNotNull(questions.topicId),
          sql`${questionExpr} like ${likePattern} escape '\\'`,
        ),
      )
      .orderBy(asc(questions.id))
      .limit(SEARCH_LIMITS.questions),
    executor
      .select({
        id: cheatsheetItems.id,
        position: cheatsheetItems.position,
        topic: cheatsheetItems.topic,
        metric: cheatsheetItems.metric,
        rule: cheatsheetItems.rule,
      })
      .from(cheatsheetItems)
      .where(sql`${cheatsheetExpr} like ${likePattern} escape '\\'`)
      .orderBy(asc(cheatsheetItems.position), asc(cheatsheetItems.id))
      .limit(SEARCH_LIMITS.cheatsheet),
    executor
      .select({
        id: laws.id,
        position: laws.position,
        number: laws.number,
        title: laws.title,
      })
      .from(laws)
      .where(sql`${lawExpr} like ${likePattern} escape '\\'`)
      .orderBy(asc(laws.position), asc(laws.id))
      .limit(SEARCH_LIMITS.laws),
    executor
      .select({
        id: articles.id,
        slug: articles.slug,
        title: articles.title,
        summary: articles.summary,
      })
      .from(articles)
      .where(
        and(
          eq(articles.status, 'published'),
          isNull(articles.deletedAt),
          sql`${articleExpr} like ${likePattern} escape '\\'`,
        ),
      )
      .orderBy(desc(articles.publishedAt), desc(articles.id))
      .limit(SEARCH_LIMITS.articles),
    executor
      .select({
        id: legalTerms.id,
        en: legalTerms.en,
        translation: legalTerms.translation,
        category: legalTerms.category,
      })
      .from(legalTerms)
      .where(sql`${termExpr} like ${likePattern} escape '\\'`)
      .orderBy(asc(legalTerms.position), asc(legalTerms.id))
      .limit(SEARCH_LIMITS.terms),
  ]);

  return {
    questions: questionRows.flatMap((row) =>
      row.topicId === null ? [] : [{ id: row.id, topicId: row.topicId, text: row.text }],
    ),
    cheatsheet: cheatsheetRows,
    laws: lawRows,
    articles: articleRows,
    terms: termRows,
  };
}
