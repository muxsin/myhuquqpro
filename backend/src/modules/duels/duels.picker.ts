import { and, eq, isNull } from 'drizzle-orm';
import { selectUnseenFirst } from '../../core/attempts/select-questions.js';
import { shuffleOptionOrder } from '../../core/attempts/shuffle.js';
import { DUEL_QUESTION_COUNT } from '../../core/config/duels.js';
import { userQuestionState } from '../../core/db/schema/activity.js';
import { questions } from '../../core/db/schema/content.js';
import type { Executor } from '../../core/db/tx.js';
import { AppError } from '../../core/http/app-error.js';

export type DuelPickerPoolRow = {
  id: string;
  seenAt: Date | null;
};

export type PickedDuelQuestions = {
  questionIds: string[];
  optionOrders: number[][];
};

export function pickDuelQuestionsFromPool(
  rows: readonly DuelPickerPoolRow[],
  count: number = DUEL_QUESTION_COUNT,
): PickedDuelQuestions {
  if (rows.length === 0) {
    throw new AppError('NOT_FOUND', 'No active practice MCQ questions available');
  }

  const poolIds: string[] = [];
  const seenIds: string[] = [];
  for (const row of rows) {
    poolIds.push(row.id);
    if (row.seenAt !== null) {
      seenIds.push(row.id);
    }
  }

  const questionIds = selectUnseenFirst(poolIds, seenIds, count);
  if (questionIds.length === 0) {
    throw new AppError('NOT_FOUND', 'No active practice MCQ questions available');
  }

  const optionOrders = questionIds.map(() => shuffleOptionOrder());
  return { questionIds, optionOrders };
}

export async function pickDuelQuestions(
  executor: Executor,
  creatorId: string,
  count: number = DUEL_QUESTION_COUNT,
): Promise<PickedDuelQuestions> {
  const rows = await executor
    .select({
      id: questions.id,
      seenAt: userQuestionState.seenAt,
    })
    .from(questions)
    .leftJoin(
      userQuestionState,
      and(eq(userQuestionState.questionId, questions.id), eq(userQuestionState.userId, creatorId)),
    )
    .where(
      and(
        eq(questions.bank, 'practice'),
        eq(questions.type, 'mcq'),
        eq(questions.isActive, true),
        isNull(questions.deletedAt),
      ),
    );

  return pickDuelQuestionsFromPool(rows, count);
}
