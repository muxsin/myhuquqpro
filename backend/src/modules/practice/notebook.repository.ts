import { and, asc, desc, eq, isNotNull, isNull, sql } from 'drizzle-orm';
import { userQuestionState } from '../../core/db/schema/activity.js';
import { questions, topics } from '../../core/db/schema/content.js';
import type { Question } from '../../core/db/schema/content.js';
import type { I18nText } from '../../core/db/types.js';
import type { Executor } from '../../core/db/tx.js';
import type { NotebookTab } from './notebook.schema.js';

export type NotebookItemRow = {
  questionId: string;
  topicId: string | null;
  topicName: I18nText | null;
  type: Question['type'];
  text: I18nText;
  options: Question['options'];
  correctIndex: number | null;
  displayAnswer: I18nText | null;
  explanation: I18nText | null;
  wrongAt: Date | null;
  savedAt: Date | null;
};

export type NotebookCounts = {
  wrong: number;
  saved: number;
};

export async function findNotebookItems(
  executor: Executor,
  userId: string,
  tab: NotebookTab,
): Promise<NotebookItemRow[]> {
  const tabCondition =
    tab === 'wrong' ? isNotNull(userQuestionState.wrongAt) : isNotNull(userQuestionState.savedAt);
  const tabOrder =
    tab === 'wrong' ? desc(userQuestionState.wrongAt) : desc(userQuestionState.savedAt);

  return executor
    .select({
      questionId: questions.id,
      topicId: questions.topicId,
      topicName: topics.name,
      type: questions.type,
      text: questions.text,
      options: questions.options,
      correctIndex: questions.correctIndex,
      displayAnswer: questions.displayAnswer,
      explanation: questions.explanation,
      wrongAt: userQuestionState.wrongAt,
      savedAt: userQuestionState.savedAt,
    })
    .from(userQuestionState)
    .innerJoin(questions, eq(userQuestionState.questionId, questions.id))
    .leftJoin(topics, eq(questions.topicId, topics.id))
    .where(
      and(
        eq(userQuestionState.userId, userId),
        tabCondition,
        eq(questions.isActive, true),
        isNull(questions.deletedAt),
      ),
    )
    .orderBy(tabOrder, asc(userQuestionState.questionId));
}

export async function countNotebookTabs(
  executor: Executor,
  userId: string,
): Promise<NotebookCounts> {
  const [row] = await executor
    .select({
      wrong: sql<number>`count(*) filter (where ${userQuestionState.wrongAt} is not null)::int`,
      saved: sql<number>`count(*) filter (where ${userQuestionState.savedAt} is not null)::int`,
    })
    .from(userQuestionState)
    .innerJoin(questions, eq(userQuestionState.questionId, questions.id))
    .where(
      and(
        eq(userQuestionState.userId, userId),
        eq(questions.isActive, true),
        isNull(questions.deletedAt),
      ),
    );
  return row ?? { wrong: 0, saved: 0 };
}

export async function isQuestionActive(executor: Executor, questionId: string): Promise<boolean> {
  const [row] = await executor
    .select({ id: questions.id })
    .from(questions)
    .where(
      and(eq(questions.id, questionId), eq(questions.isActive, true), isNull(questions.deletedAt)),
    )
    .limit(1);
  return Boolean(row);
}

export async function upsertSavedQuestion(
  executor: Executor,
  userId: string,
  questionId: string,
  now: Date,
): Promise<void> {
  await executor
    .insert(userQuestionState)
    .values({ userId, questionId, savedAt: now })
    .onConflictDoUpdate({
      target: [userQuestionState.userId, userQuestionState.questionId],
      set: { savedAt: now },
    });
}

export async function clearSavedQuestion(
  executor: Executor,
  userId: string,
  questionId: string,
): Promise<void> {
  await executor
    .update(userQuestionState)
    .set({ savedAt: null })
    .where(
      and(
        eq(userQuestionState.userId, userId),
        eq(userQuestionState.questionId, questionId),
        isNotNull(userQuestionState.savedAt),
      ),
    );
}

export async function clearWrongQuestion(
  executor: Executor,
  userId: string,
  questionId: string,
): Promise<void> {
  await executor
    .update(userQuestionState)
    .set({ wrongAt: null })
    .where(
      and(
        eq(userQuestionState.userId, userId),
        eq(userQuestionState.questionId, questionId),
        isNotNull(userQuestionState.wrongAt),
      ),
    );
}

export async function clearNotebookTab(
  executor: Executor,
  userId: string,
  tab: NotebookTab,
): Promise<number> {
  const rows = await executor
    .update(userQuestionState)
    .set(tab === 'wrong' ? { wrongAt: null } : { savedAt: null })
    .where(
      and(
        eq(userQuestionState.userId, userId),
        tab === 'wrong'
          ? isNotNull(userQuestionState.wrongAt)
          : isNotNull(userQuestionState.savedAt),
      ),
    )
    .returning({ questionId: userQuestionState.questionId });
  return rows.length;
}
