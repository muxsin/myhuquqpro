import { and, eq, isNotNull } from 'drizzle-orm';
import type { SelectedAttemptItem } from '../../../core/attempts/policy.js';
import { DEFAULT_TIMER_MINUTES } from '../../../core/config/constants.js';
import { userQuestionState } from '../../../core/db/schema/activity.js';
import type { Question } from '../../../core/db/schema/content.js';
import type { Tx } from '../../../core/db/tx.js';
import { selectUnseenFirst } from '../lib/select-questions.js';
import { shuffleOptionOrder } from '../lib/shuffle.js';

export type SelectableQuestion = {
  id: string;
  type: Question['type'];
};

export async function findUserSeenQuestionIds(tx: Tx, userId: string): Promise<string[]> {
  const rows = await tx
    .select({ questionId: userQuestionState.questionId })
    .from(userQuestionState)
    .where(and(eq(userQuestionState.userId, userId), isNotNull(userQuestionState.seenAt)));
  return rows.map((row) => row.questionId);
}

export function buildSelectedItems(
  pool: readonly SelectableQuestion[],
  seenIds: readonly string[],
  limit: number,
): SelectedAttemptItem[] {
  const pickedIds = selectUnseenFirst(
    pool.map((item) => item.id),
    seenIds,
    limit,
  );
  return toSelectedItems(pool, pickedIds);
}

export function toSelectedItems(
  pool: readonly SelectableQuestion[],
  pickedIds: readonly string[],
): SelectedAttemptItem[] {
  const typeById = new Map(pool.map((item) => [item.id, item.type]));
  return pickedIds.map((questionId) => ({
    questionId,
    optionOrder: typeById.get(questionId) === 'mcq' ? shuffleOptionOrder() : null,
  }));
}

export function resolvePracticeDurationSeconds(timerMinutes: number | undefined): number | null {
  const minutes = timerMinutes ?? DEFAULT_TIMER_MINUTES;
  return minutes === 0 ? null : minutes * 60;
}
