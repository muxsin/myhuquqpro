import { and, asc, eq, isNull } from 'drizzle-orm';
import type { AttemptPolicy } from '../../../core/attempts/policy.js';
import { loadCachedTopicQuestionPool } from '../../../core/attempts/question-pool.js';
import type { QuestionPoolCacheDeps } from '../../../core/attempts/question-pool.js';
import { DEMO_SIZE } from '../../../core/config/constants.js';
import { questions } from '../../../core/db/schema/content.js';
import { AppError } from '../../../core/http/app-error.js';
import { selectEvenlyByTopic } from '../lib/select-questions.js';
import {
  findUserSeenQuestionIds,
  resolvePracticeDurationSeconds,
  toSelectedItems,
} from './select-helpers.js';

export function createDemoPolicy(deps: QuestionPoolCacheDeps = {}): AttemptPolicy {
  return {
    kind: 'demo',
    mode: 'practice',
    gate() {
      return;
    },
    durationSeconds(input) {
      return resolvePracticeDurationSeconds(input.timerMinutes);
    },
    async select(ctx) {
      const pool = await loadCachedTopicQuestionPool({
        deps,
        bank: 'practice',
        loadFromDb: () =>
          ctx.tx
            .select({ id: questions.id, type: questions.type, topicId: questions.topicId })
            .from(questions)
            .where(
              and(
                eq(questions.bank, 'practice'),
                eq(questions.isActive, true),
                isNull(questions.deletedAt),
              ),
            )
            .orderBy(asc(questions.id)),
      });

      if (pool.length === 0) {
        throw new AppError('NOT_FOUND', 'No active practice questions available');
      }

      const seenIds = ctx.user ? await findUserSeenQuestionIds(ctx.tx, ctx.user.id) : [];
      return toSelectedItems(pool, selectEvenlyByTopic(pool, seenIds, DEMO_SIZE));
    },
  };
}
