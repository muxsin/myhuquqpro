import { and, asc, eq, isNull } from 'drizzle-orm';
import type { AttemptPolicy } from '../../../core/attempts/policy.js';
import { loadCachedQuestionPool } from '../../../core/attempts/question-pool.js';
import type { QuestionPoolCacheDeps } from '../../../core/attempts/question-pool.js';
import { PRACTICE_SIZE } from '../../../core/config/constants.js';
import { questions, topics } from '../../../core/db/schema/content.js';
import { AppError } from '../../../core/http/app-error.js';
import {
  buildSelectedItems,
  findUserSeenQuestionIds,
  resolvePracticeDurationSeconds,
} from './select-helpers.js';

export function createPracticePolicy(deps: QuestionPoolCacheDeps = {}): AttemptPolicy {
  return {
    kind: 'practice',
    mode: 'practice',
    async gate(ctx) {
      if (!ctx.input.topicId) {
        throw new AppError('VALIDATION_ERROR', 'topicId is required for topic practice');
      }
      const [topic] = await ctx.tx
        .select({ id: topics.id })
        .from(topics)
        .where(eq(topics.id, ctx.input.topicId));
      if (!topic) {
        throw new AppError('NOT_FOUND', 'Topic not found');
      }
    },
    durationSeconds(input) {
      return resolvePracticeDurationSeconds(input.timerMinutes);
    },
    async select(ctx) {
      const topicId = ctx.input.topicId;
      if (!topicId) {
        throw new AppError('VALIDATION_ERROR', 'topicId is required for topic practice');
      }
      const pool = await loadCachedQuestionPool({
        deps,
        topicId,
        bank: 'practice',
        loadFromDb: () =>
          ctx.tx
            .select({ id: questions.id, type: questions.type })
            .from(questions)
            .where(
              and(
                eq(questions.topicId, topicId),
                eq(questions.bank, 'practice'),
                eq(questions.isActive, true),
                isNull(questions.deletedAt),
              ),
            )
            .orderBy(asc(questions.id)),
      });

      if (pool.length === 0) {
        throw new AppError('NOT_FOUND', 'No active practice questions found for this topic');
      }

      const seenIds = ctx.user ? await findUserSeenQuestionIds(ctx.tx, ctx.user.id) : [];
      return buildSelectedItems(pool, seenIds, PRACTICE_SIZE);
    },
  };
}
