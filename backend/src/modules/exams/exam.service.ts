import type { SelectedAttemptItem } from '../../core/attempts/policy.js';
import { selectUnseenFirst } from '../../core/attempts/select-questions.js';
import { shuffleOptionOrder } from '../../core/attempts/shuffle.js';
import type { AuthUser } from '../../core/auth/active-user.js';
import type { RedisHandle } from '../../core/cache/redis.js';
import { EXAM_OPEN, EXAM_Y1, EXAM_Y2_SETS } from '../../core/config/constants.js';
import type { Executor, RootDatabase } from '../../core/db/tx.js';
import { AppError } from '../../core/http/app-error.js';
import type { Logger } from '../../core/logger/logger.js';
import { isProActive } from '../../core/pro/is-pro-active.js';
import {
  examPoolCacheKeys,
  findSeenQuestionIdsInPools,
  invalidateExamPools,
  loadExamPools,
} from './exam.repository.js';

export { examPoolCacheKeys };

export type ExamServiceDeps = {
  db: RootDatabase;
  redis: RedisHandle | null;
  logger: Logger;
  cacheTimeoutMs?: number | undefined;
};

export type ExamService = {
  assertCanStartExam: (user: AuthUser | null, now: Date) => void;
  selectExamItems: (options: {
    tx?: Executor | undefined;
    userId: string | null;
  }) => Promise<SelectedAttemptItem[]>;
  invalidatePools: () => Promise<void>;
};

export function createExamService({
  db,
  redis,
  logger,
  cacheTimeoutMs,
}: ExamServiceDeps): ExamService {
  return {
    assertCanStartExam(user, now) {
      if (!user) {
        throw new AppError('UNAUTHORIZED', 'Authentication required for national exam');
      }
      if (!isProActive(user, now)) {
        throw new AppError('PRO_REQUIRED', 'Active PRO subscription required for national exam');
      }
    },

    async selectExamItems({ tx, userId }) {
      const executor = tx ?? db;
      const pools = await loadExamPools({ executor, redis, logger, cacheTimeoutMs });

      const allPoolIds: string[] = [
        ...pools.y1,
        ...pools.y2.flatMap((set) => set.questionIds),
        ...pools.open,
      ];
      if (allPoolIds.length === 0) {
        throw new AppError('NOT_FOUND', 'No active exam questions available');
      }

      const seenIds = userId ? await findSeenQuestionIdsInPools(executor, userId, allPoolIds) : [];
      const seenSet = new Set(seenIds);

      const selectedIds = new Set<string>();
      const items: SelectedAttemptItem[] = [];

      const pickedY1Ids = selectUnseenFirst(pools.y1, seenSet, EXAM_Y1);
      for (const questionId of pickedY1Ids) {
        if (selectedIds.has(questionId)) continue;
        selectedIds.add(questionId);
        items.push({
          questionId,
          optionOrder: shuffleOptionOrder(),
          section: 'y1',
        });
      }

      const y2SetIds = pools.y2.map((set) => set.scenarioSetId);
      const seenY2SetIds = pools.y2
        .filter((set) => set.questionIds.some((questionId) => seenSet.has(questionId)))
        .map((set) => set.scenarioSetId);
      const pickedY2SetIds = selectUnseenFirst(y2SetIds, seenY2SetIds, EXAM_Y2_SETS);
      const y2ById = new Map(pools.y2.map((set) => [set.scenarioSetId, set]));

      for (const setId of pickedY2SetIds) {
        const set = y2ById.get(setId);
        if (!set) continue;
        for (const questionId of set.questionIds) {
          if (selectedIds.has(questionId)) continue;
          selectedIds.add(questionId);
          items.push({
            questionId,
            optionOrder: shuffleOptionOrder(),
            section: 'y2',
          });
        }
      }

      const remainingOpenPool = pools.open.filter((questionId) => !selectedIds.has(questionId));
      const pickedOpenIds = selectUnseenFirst(remainingOpenPool, seenSet, EXAM_OPEN);
      for (const questionId of pickedOpenIds) {
        if (selectedIds.has(questionId)) continue;
        selectedIds.add(questionId);
        items.push({
          questionId,
          optionOrder: null,
          section: 'open',
        });
      }

      return items;
    },

    async invalidatePools() {
      await invalidateExamPools({ redis, logger, cacheTimeoutMs });
    },
  };
}
