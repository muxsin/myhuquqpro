import { and, asc, eq, inArray, isNotNull, isNull } from 'drizzle-orm';
import type { AttemptPolicy } from '../../core/attempts/policy.js';
import { loadCachedQuestionPool } from '../../core/attempts/question-pool.js';
import type { QuestionPoolCacheDeps } from '../../core/attempts/question-pool.js';
import { selectUnseenFirst } from '../../core/attempts/select-questions.js';
import { shuffleOptionOrder } from '../../core/attempts/shuffle.js';
import { LEGAL_EN_QUESTION_COUNT } from '../../core/config/constants.js';
import { userQuestionState } from '../../core/db/schema/activity.js';
import { questions } from '../../core/db/schema/content.js';
import { AppError } from '../../core/http/app-error.js';

export function createLegalEnglishPolicy(deps: QuestionPoolCacheDeps = {}): AttemptPolicy {
  return {
    kind: 'legal_en',
    mode: 'practice',
    gate() {
      return;
    },
    durationSeconds() {
      return null;
    },
    async select(ctx) {
      const pool = await loadCachedQuestionPool({
        deps,
        topicId: 'all',
        bank: 'legal_en',
        loadFromDb: () =>
          ctx.tx
            .select({ id: questions.id, type: questions.type })
            .from(questions)
            .where(
              and(
                eq(questions.bank, 'legal_en'),
                eq(questions.isActive, true),
                isNull(questions.deletedAt),
              ),
            )
            .orderBy(asc(questions.id)),
      });

      if (pool.length === 0) {
        throw new AppError('NOT_FOUND', 'No active Legal English questions available');
      }

      const poolIds = pool.map((row) => row.id);
      const seenRows = ctx.user
        ? await ctx.tx
            .select({ questionId: userQuestionState.questionId })
            .from(userQuestionState)
            .where(
              and(
                eq(userQuestionState.userId, ctx.user.id),
                inArray(userQuestionState.questionId, poolIds),
                isNotNull(userQuestionState.seenAt),
              ),
            )
        : [];

      const typeById = new Map(pool.map((row) => [row.id, row.type]));
      const pickedIds = selectUnseenFirst(
        poolIds,
        seenRows.map((row) => row.questionId),
        LEGAL_EN_QUESTION_COUNT,
      );

      return pickedIds.map((questionId) => ({
        questionId,
        optionOrder: typeById.get(questionId) === 'mcq' ? shuffleOptionOrder() : null,
      }));
    },
  };
}
