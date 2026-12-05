import { and, asc, desc, eq, isNotNull, isNull, sql } from 'drizzle-orm';
import { NOTEBOOK_PAGE_SIZE_DEFAULT } from '../../core/config/constants.js';
import { attemptItems, attempts, userQuestionState } from '../../core/db/schema/activity.js';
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
  page = 1,
  size = NOTEBOOK_PAGE_SIZE_DEFAULT,
): Promise<NotebookItemRow[]> {
  const tabCondition =
    tab === 'wrong' ? isNotNull(userQuestionState.wrongAt) : isNotNull(userQuestionState.savedAt);
  const tabOrder =
    tab === 'wrong' ? desc(userQuestionState.wrongAt) : desc(userQuestionState.savedAt);

  const inActiveAttemptExpr = sql<boolean>`exists (
    select 1
    from ${attemptItems}
    inner join ${attempts} on ${attempts.id} = ${attemptItems.attemptId}
    where ${attempts.userId} = ${userId}
      and ${attempts.status} = 'active'
      and ${attemptItems.questionId} = ${userQuestionState.questionId}
  )`;

  const rows = await executor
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
      solvedAt: userQuestionState.solvedAt,
      wrongAt: userQuestionState.wrongAt,
      savedAt: userQuestionState.savedAt,
      inActiveAttempt: inActiveAttemptExpr,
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
    .orderBy(tabOrder, asc(userQuestionState.questionId))
    .limit(size)
    .offset((page - 1) * size);

  return rows.map((row) => {
    const hideKey = (row.solvedAt === null && row.wrongAt === null) || row.inActiveAttempt;
    return {
      questionId: row.questionId,
      topicId: row.topicId,
      topicName: row.topicName,
      type: row.type,
      text: row.text,
      options: row.options,
      correctIndex: hideKey ? null : row.correctIndex,
      displayAnswer: hideKey ? null : row.displayAnswer,
      explanation: hideKey ? null : row.explanation,
      wrongAt: row.wrongAt,
      savedAt: row.savedAt,
    };
  });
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

export async function markQuestionSavedIfSeen(
  executor: Executor,
  userId: string,
  questionId: string,
  now: Date,
): Promise<boolean> {
  const rows = await executor
    .update(userQuestionState)
    .set({ savedAt: now })
    .where(
      and(
        eq(userQuestionState.userId, userId),
        eq(userQuestionState.questionId, questionId),
        isNotNull(userQuestionState.seenAt),
      ),
    )
    .returning({ questionId: userQuestionState.questionId });
  return rows.length > 0;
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
