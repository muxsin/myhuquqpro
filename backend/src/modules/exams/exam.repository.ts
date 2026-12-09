import { and, asc, eq, inArray, isNotNull, isNull } from 'drizzle-orm';
import { z } from 'zod';
import { createCache } from '../../core/cache/cache.js';
import { CACHE_TTL, examPoolCacheKey } from '../../core/cache/keys.js';
import type { RedisHandle } from '../../core/cache/redis.js';
import { CACHE_OP_TIMEOUT_MS, EXAM_POOL_PARTS } from '../../core/config/constants.js';
import { userQuestionState } from '../../core/db/schema/activity.js';
import { questions, scenarioSets } from '../../core/db/schema/content.js';
import type { Executor } from '../../core/db/tx.js';
import type { Logger } from '../../core/logger/logger.js';

export const y1PoolSchema = z.array(z.string().min(1));

export const y2ScenarioSetPoolItemSchema = z.object({
  scenarioSetId: z.string().min(1),
  questionIds: z.array(z.string().min(1)).min(1),
});

export const y2PoolSchema = z.array(y2ScenarioSetPoolItemSchema);
export const openPoolSchema = z.array(z.string().min(1));

export type Y2ScenarioSetPoolItem = z.infer<typeof y2ScenarioSetPoolItemSchema>;

export type ExamPools = {
  y1: readonly string[];
  y2: readonly Y2ScenarioSetPoolItem[];
  open: readonly string[];
};

export type ExamPoolReadDeps = {
  executor: Executor;
  redis: RedisHandle | null;
  logger: Logger;
  cacheTimeoutMs?: number | undefined;
};

export type ExamPoolCacheDeps = {
  redis: RedisHandle | null;
  logger: Logger;
  cacheTimeoutMs?: number | undefined;
};

export function examPoolCacheKeys(): readonly string[] {
  return EXAM_POOL_PARTS.map((part) => examPoolCacheKey(part));
}

export async function queryExamY1Pool(executor: Executor): Promise<string[]> {
  const rows = await executor
    .select({ id: questions.id })
    .from(questions)
    .where(
      and(
        inArray(questions.bank, ['practice', 'cert_y1']),
        eq(questions.type, 'mcq'),
        eq(questions.isActive, true),
        isNull(questions.deletedAt),
      ),
    )
    .orderBy(asc(questions.id));

  return rows.map((row) => row.id);
}

export async function queryExamY2Pool(executor: Executor): Promise<Y2ScenarioSetPoolItem[]> {
  const rows = await executor
    .select({
      scenarioSetId: scenarioSets.id,
      questionId: questions.id,
    })
    .from(scenarioSets)
    .innerJoin(questions, eq(questions.scenarioSetId, scenarioSets.id))
    .where(
      and(eq(questions.bank, 'cert_y2'), eq(questions.isActive, true), isNull(questions.deletedAt)),
    )
    .orderBy(asc(scenarioSets.id), asc(questions.id));

  const sets = new Map<string, string[]>();
  for (const row of rows) {
    const existing = sets.get(row.scenarioSetId);
    if (existing) {
      existing.push(row.questionId);
    } else {
      sets.set(row.scenarioSetId, [row.questionId]);
    }
  }

  return [...sets.entries()].map(([scenarioSetId, questionIds]) => ({
    scenarioSetId,
    questionIds,
  }));
}

export async function queryExamOpenPool(executor: Executor): Promise<string[]> {
  const rows = await executor
    .select({ id: questions.id })
    .from(questions)
    .where(
      and(
        eq(questions.bank, 'cert_open'),
        eq(questions.isActive, true),
        isNull(questions.deletedAt),
      ),
    )
    .orderBy(asc(questions.id));

  return rows.map((row) => row.id);
}

export async function loadExamPools({
  executor,
  redis,
  logger,
  cacheTimeoutMs = CACHE_OP_TIMEOUT_MS,
}: ExamPoolReadDeps): Promise<ExamPools> {
  const cache = createCache({ redis, logger, timeoutMs: cacheTimeoutMs });

  const y1 = await cache.getOrSet({
    key: examPoolCacheKey('y1'),
    ttlSeconds: CACHE_TTL.examPool,
    schema: y1PoolSchema,
    fn: () => queryExamY1Pool(executor),
  });

  const y2 = await cache.getOrSet({
    key: examPoolCacheKey('y2'),
    ttlSeconds: CACHE_TTL.examPool,
    schema: y2PoolSchema,
    fn: () => queryExamY2Pool(executor),
  });

  const open = await cache.getOrSet({
    key: examPoolCacheKey('open'),
    ttlSeconds: CACHE_TTL.examPool,
    schema: openPoolSchema,
    fn: () => queryExamOpenPool(executor),
  });

  return { y1, y2, open };
}

export async function invalidateExamPools({
  redis,
  logger,
  cacheTimeoutMs = CACHE_OP_TIMEOUT_MS,
}: ExamPoolCacheDeps): Promise<void> {
  const cache = createCache({ redis, logger, timeoutMs: cacheTimeoutMs });
  await Promise.all(examPoolCacheKeys().map((key) => cache.invalidateKey(key)));
}

export async function findSeenQuestionIdsInPools(
  executor: Executor,
  userId: string,
  poolQuestionIds: readonly string[],
): Promise<string[]> {
  const uniqueIds = [...new Set(poolQuestionIds)];
  if (uniqueIds.length === 0) return [];

  const rows = await executor
    .select({ questionId: userQuestionState.questionId })
    .from(userQuestionState)
    .where(
      and(
        eq(userQuestionState.userId, userId),
        inArray(userQuestionState.questionId, uniqueIds),
        isNotNull(userQuestionState.seenAt),
      ),
    );

  return rows.map((row) => row.questionId);
}
