import { createHash } from 'node:crypto';
import { and, eq, notInArray, sql } from 'drizzle-orm';
import type { SQL } from 'drizzle-orm';
import { LEGAL_EN_QUESTION_PREFIX, LEGAL_EN_TOPIC_ID } from '../../core/config/constants.js';
import { questions } from '../../core/db/schema/content.js';
import type { LegalTerm } from '../../core/db/schema/content.js';
import type { Executor } from '../../core/db/tx.js';
import { I18N_OPTIONS_COUNT } from '../../core/db/types.js';
import type { I18nOptions, I18nText } from '../../core/db/types.js';
import { findAllLegalTerms } from './legal-english.repository.js';

const DISTRACTOR_COUNT = I18N_OPTIONS_COUNT - 1;
const UPSERT_BATCH_SIZE = 250;

export type BuiltLegalEnglishQuestion = {
  id: string;
  topicId: typeof LEGAL_EN_TOPIC_ID;
  type: 'mcq';
  bank: 'legal_en';
  scenarioSetId: null;
  scenarioText: null;
  text: I18nText;
  options: I18nOptions;
  correctIndex: number;
  acceptedAnswers: null;
  displayAnswer: null;
  explanation: I18nText;
  isActive: true;
};

export type LegalEnglishSyncStats = {
  total: number;
  inserted: number;
  updated: number;
  unchanged: number;
};

function normalizeUz(value: string): string {
  return value.trim().toLowerCase();
}

function sha256Buffer(value: string): Buffer {
  return createHash('sha256').update(value, 'utf8').digest();
}

function sha256Hex(value: string): string {
  return sha256Buffer(value).toString('hex');
}

function cloneI18nText(value: I18nText): I18nText {
  return {
    uz: value.uz,
    ...(value.ru !== undefined ? { ru: value.ru } : {}),
    ...(value.en !== undefined ? { en: value.en } : {}),
  };
}

function selectDistractors(term: LegalTerm, terms: readonly LegalTerm[]): LegalTerm[] {
  const correctUzNorm = normalizeUz(term.translation.uz);
  const candidates = terms
    .filter(
      (candidate) =>
        candidate.id !== term.id && normalizeUz(candidate.translation.uz) !== correctUzNorm,
    )
    .map((candidate) => ({
      term: candidate,
      sameCategory: candidate.category === term.category,
      hash: sha256Hex(`${term.id}:${candidate.id}`),
    }))
    .sort((a, b) => {
      if (a.sameCategory !== b.sameCategory) return a.sameCategory ? -1 : 1;
      if (a.hash !== b.hash) return a.hash < b.hash ? -1 : 1;
      if (a.term.id !== b.term.id) return a.term.id < b.term.id ? -1 : 1;
      return 0;
    });

  const seenUz = new Set<string>([correctUzNorm]);
  const selected: LegalTerm[] = [];
  for (const candidate of candidates) {
    const normalized = normalizeUz(candidate.term.translation.uz);
    if (seenUz.has(normalized)) continue;
    seenUz.add(normalized);
    selected.push(candidate.term);
    if (selected.length === DISTRACTOR_COUNT) break;
  }

  if (selected.length < DISTRACTOR_COUNT) {
    throw new Error(
      `Insufficient distinct legal terms to build MCQ distractors for "${term.id}": expected ${DISTRACTOR_COUNT}, got ${selected.length}`,
    );
  }

  return selected;
}

export function buildLegalEnglishQuestions(
  terms: readonly LegalTerm[],
): BuiltLegalEnglishQuestion[] {
  return terms.map((term) => {
    const distractors = selectDistractors(term, terms);
    const correctIndex = sha256Buffer(term.id).readUInt8(0) % I18N_OPTIONS_COUNT;

    const options: I18nOptions = [];
    let distractorCursor = 0;
    for (let idx = 0; idx < I18N_OPTIONS_COUNT; idx += 1) {
      if (idx === correctIndex) {
        options.push(cloneI18nText(term.translation));
      } else {
        const distractor = distractors[distractorCursor];
        if (!distractor) {
          throw new Error(`Missing distractor at index ${distractorCursor} for "${term.id}"`);
        }
        options.push(cloneI18nText(distractor.translation));
        distractorCursor += 1;
      }
    }

    const trimmedExample = term.example?.trim() ?? '';
    const explanation: I18nText = {
      uz:
        trimmedExample.length > 0
          ? `${term.en} — ${term.translation.uz}. ${trimmedExample}`
          : `${term.en} — ${term.translation.uz}.`,
    };

    return {
      id: `${LEGAL_EN_QUESTION_PREFIX}${term.id}`,
      topicId: LEGAL_EN_TOPIC_ID,
      type: 'mcq',
      bank: 'legal_en',
      scenarioSetId: null,
      scenarioText: null,
      text: {
        uz: `"${term.en}" yuridik atamasining oʻzbekcha maʼnosi nima?`,
        ru: `Что означает юридический термин "${term.en}"?`,
        en: `What does the legal term "${term.en}" mean in Uzbek?`,
      },
      options,
      correctIndex,
      acceptedAnswers: null,
      displayAnswer: null,
      explanation,
      isActive: true,
    };
  });
}

function excluded(colName: string): SQL {
  return sql.raw(`excluded."${colName}"`);
}

function distinctFromAny(pairs: readonly [SQL, string][]): SQL {
  const clauses = pairs.map(([col, name]) => sql`(${col} IS DISTINCT FROM ${excluded(name)})`);
  return sql.join(clauses, sql` OR `);
}

export async function syncLegalEnglishQuestions(
  executor: Executor,
): Promise<LegalEnglishSyncStats> {
  const terms = await findAllLegalTerms(executor);
  const built = buildLegalEnglishQuestions(terms);

  const returnedAll: { inserted: boolean }[] = [];
  for (let i = 0; i < built.length; i += UPSERT_BATCH_SIZE) {
    const batch = built.slice(i, i + UPSERT_BATCH_SIZE).map((question) => ({
      ...question,
      deletedAt: null,
    }));
    const returned = await executor
      .insert(questions)
      .values(batch)
      .onConflictDoUpdate({
        target: questions.id,
        set: {
          topicId: excluded('topic_id'),
          type: excluded('type'),
          bank: excluded('bank'),
          scenarioSetId: excluded('scenario_set_id'),
          scenarioText: excluded('scenario_text'),
          text: excluded('text'),
          options: excluded('options'),
          correctIndex: excluded('correct_index'),
          acceptedAnswers: excluded('accepted_answers'),
          displayAnswer: excluded('display_answer'),
          explanation: excluded('explanation'),
          isActive: excluded('is_active'),
          deletedAt: excluded('deleted_at'),
          updatedAt: sql`now()`,
        },
        setWhere: distinctFromAny([
          [sql`${questions.topicId}`, 'topic_id'],
          [sql`${questions.type}`, 'type'],
          [sql`${questions.bank}`, 'bank'],
          [sql`${questions.scenarioSetId}`, 'scenario_set_id'],
          [sql`${questions.scenarioText}`, 'scenario_text'],
          [sql`${questions.text}`, 'text'],
          [sql`${questions.options}`, 'options'],
          [sql`${questions.correctIndex}`, 'correct_index'],
          [sql`${questions.acceptedAnswers}`, 'accepted_answers'],
          [sql`${questions.displayAnswer}`, 'display_answer'],
          [sql`${questions.explanation}`, 'explanation'],
          [sql`${questions.isActive}`, 'is_active'],
          [sql`${questions.deletedAt}`, 'deleted_at'],
        ]),
      })
      .returning({ inserted: sql<boolean>`(xmax = 0)` });
    returnedAll.push(...returned);
  }

  const currentIds = built.map((question) => question.id);
  const staleCondition =
    currentIds.length > 0
      ? and(
          eq(questions.bank, 'legal_en'),
          eq(questions.isActive, true),
          notInArray(questions.id, currentIds),
        )
      : and(eq(questions.bank, 'legal_en'), eq(questions.isActive, true));

  await executor
    .update(questions)
    .set({
      isActive: false,
      updatedAt: sql`now()`,
    })
    .where(staleCondition);

  const inserted = returnedAll.filter((row) => row.inserted).length;
  const updated = returnedAll.length - inserted;
  const total = built.length;
  const unchanged = total - returnedAll.length;
  return { total, inserted, updated, unchanged };
}
