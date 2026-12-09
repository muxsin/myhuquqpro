import { and, asc, desc, eq, inArray, isNotNull, isNull, sql } from 'drizzle-orm';
import type { SQL } from 'drizzle-orm';
import { QUESTION_IMPORT_BATCH_SIZE } from '../../core/config/questions.js';
import { questions, scenarioSets, topics } from '../../core/db/schema/content.js';
import type { Question } from '../../core/db/schema/content.js';
import type { Executor } from '../../core/db/tx.js';
import type { I18nOptions, I18nText } from '../../core/db/types.js';

export type QuestionRow = Question;

export type QuestionValues = {
  topicId: string;
  type: 'mcq' | 'open';
  bank: 'practice' | 'cert_y1' | 'cert_y2' | 'cert_open';
  scenarioSetId: string | null;
  scenarioText: I18nText | null;
  text: I18nText;
  options: I18nOptions | null;
  correctIndex: number | null;
  acceptedAnswers: string[] | null;
  displayAnswer: I18nText | null;
  explanation: I18nText | null;
  isActive: boolean;
};

export type ListQuestionsParams = {
  topic?: string | undefined;
  bank?: QuestionRow['bank'] | undefined;
  type?: QuestionRow['type'] | undefined;
  q?: string | undefined;
  active?: boolean | undefined;
  page: number;
  size: number;
};

function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, '\\$&');
}

export async function findAdminQuestions(
  executor: Executor,
  params: ListQuestionsParams,
): Promise<{ rows: QuestionRow[]; total: number }> {
  const conditions: SQL[] = [isNull(questions.deletedAt)];
  if (params.topic) conditions.push(eq(questions.topicId, params.topic));
  if (params.bank) conditions.push(eq(questions.bank, params.bank));
  if (params.type) conditions.push(eq(questions.type, params.type));
  if (params.active !== undefined) conditions.push(eq(questions.isActive, params.active));
  if (params.q) {
    const pattern = `%${escapeLike(params.q)}%`;
    conditions.push(
      sql`(${questions.id} ilike ${pattern} escape '\\' or ${questions.text}->>'uz' ilike ${pattern} escape '\\' or ${questions.text}->>'ru' ilike ${pattern} escape '\\' or ${questions.text}->>'en' ilike ${pattern} escape '\\')`,
    );
  }
  const where = and(...conditions);

  const [rows, totals] = await Promise.all([
    executor
      .select()
      .from(questions)
      .where(where)
      .orderBy(desc(questions.updatedAt), asc(questions.id))
      .limit(params.size)
      .offset((params.page - 1) * params.size),
    executor
      .select({ total: sql<number>`count(*)::int` })
      .from(questions)
      .where(where),
  ]);
  return { rows, total: totals[0]?.total ?? 0 };
}

export async function findQuestionById(
  executor: Executor,
  id: string,
): Promise<QuestionRow | undefined> {
  const [row] = await executor
    .select()
    .from(questions)
    .where(and(eq(questions.id, id), isNull(questions.deletedAt)))
    .limit(1);
  return row;
}

export async function findQuestionsByIdsIncludingDeleted(
  executor: Executor,
  ids: readonly string[],
): Promise<QuestionRow[]> {
  if (ids.length === 0) return [];
  return executor
    .select()
    .from(questions)
    .where(inArray(questions.id, [...ids]));
}

export async function findExportQuestions(
  executor: Executor,
  params: { topic?: string | undefined; bank?: QuestionRow['bank'] | undefined },
): Promise<QuestionRow[]> {
  const conditions: SQL[] = [
    isNull(questions.deletedAt),
    isNotNull(questions.topicId),
    sql`${questions.bank} <> 'legal_en'`,
  ];
  if (params.topic) conditions.push(eq(questions.topicId, params.topic));
  if (params.bank) conditions.push(eq(questions.bank, params.bank));
  return executor
    .select()
    .from(questions)
    .where(and(...conditions))
    .orderBy(asc(questions.topicId), asc(questions.bank), asc(questions.id));
}

export async function findExistingTopicIds(
  executor: Executor,
  ids: readonly string[],
): Promise<Set<string>> {
  if (ids.length === 0) return new Set();
  const rows = await executor
    .select({ id: topics.id })
    .from(topics)
    .where(inArray(topics.id, [...ids]));
  return new Set(rows.map((row) => row.id));
}

export async function findExistingScenarioSetIds(
  executor: Executor,
  ids: readonly string[],
): Promise<Set<string>> {
  if (ids.length === 0) return new Set();
  const rows = await executor
    .select({ id: scenarioSets.id })
    .from(scenarioSets)
    .where(inArray(scenarioSets.id, [...ids]));
  return new Set(rows.map((row) => row.id));
}

export async function insertQuestion(
  executor: Executor,
  id: string,
  values: QuestionValues,
): Promise<QuestionRow> {
  const [row] = await executor
    .insert(questions)
    .values({ id, ...values })
    .returning();
  if (!row) throw new Error('Failed to insert question');
  return row;
}

export async function updateQuestionById(
  executor: Executor,
  id: string,
  values: QuestionValues,
  updatedAt: Date,
): Promise<QuestionRow | undefined> {
  const [row] = await executor
    .update(questions)
    .set({ ...values, updatedAt })
    .where(and(eq(questions.id, id), isNull(questions.deletedAt)))
    .returning();
  return row;
}

export async function softDeleteQuestionById(
  executor: Executor,
  id: string,
  at: Date,
): Promise<QuestionRow | undefined> {
  const [row] = await executor
    .update(questions)
    .set({ deletedAt: at, updatedAt: at })
    .where(and(eq(questions.id, id), isNull(questions.deletedAt)))
    .returning();
  return row;
}

function excluded(column: string): SQL {
  return sql.raw(`excluded."${column}"`);
}

export async function upsertQuestions(
  executor: Executor,
  rows: readonly (QuestionValues & { id: string })[],
  at: Date,
): Promise<void> {
  for (let i = 0; i < rows.length; i += QUESTION_IMPORT_BATCH_SIZE) {
    const batch = rows.slice(i, i + QUESTION_IMPORT_BATCH_SIZE);
    await executor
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
          updatedAt: at,
        },
        setWhere: isNull(questions.deletedAt),
      });
  }
}
