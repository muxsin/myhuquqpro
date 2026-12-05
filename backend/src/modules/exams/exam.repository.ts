import { and, asc, eq, inArray, isNotNull, isNull } from 'drizzle-orm';
import { z } from 'zod';
import { invalidateCache, readJsonCache, writeJsonCache } from '../../core/cache/json-cache.js';
import type { RedisHandle } from '../../core/cache/redis.js';
import {
  CACHE_OP_TIMEOUT_MS,
  EXAM_POOL_CACHE_PREFIX,
  EXAM_POOL_CACHE_TTL_SECONDS,
  EXAM_POOL_PARTS,
} from '../../core/config/constants.js';
import type { ExamPoolPart } from '../../core/config/constants.js';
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

export function examPoolCacheKey(part: ExamPoolPart): string {
  return `${EXAM_POOL_CACHE_PREFIX}${part}`;
}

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

async function loadCachedPool<T>(options: {
  redis: RedisHandle | null;
  logger: Logger;
  key: string;
  schema: z.ZodType<T>;
  timeoutMs: number;
  loadFromDb: () => Promise<T>;
}): Promise<T> {
  const cached = await readJsonCache({
    redis: options.redis,
    logger: options.logger,
    key: options.key,
    schema: options.schema,
    timeoutMs: options.timeoutMs,
  });
  if (cached) return cached;

  const fresh = await options.loadFromDb();
  await writeJsonCache({
    redis: options.redis,
    logger: options.logger,
    key: options.key,
    value: fresh,
    ttlSeconds: EXAM_POOL_CACHE_TTL_SECONDS,
    timeoutMs: options.timeoutMs,
  });
  return fresh;
}

export async function loadExamPools({
  executor,
  redis,
  logger,
  cacheTimeoutMs = CACHE_OP_TIMEOUT_MS,
}: ExamPoolReadDeps): Promise<ExamPools> {
  const y1 = await loadCachedPool({
    redis,
    logger,
    key: examPoolCacheKey('y1'),
    schema: y1PoolSchema,
    timeoutMs: cacheTimeoutMs,
    loadFromDb: () => queryExamY1Pool(executor),
  });

  const y2 = await loadCachedPool({
    redis,
    logger,
    key: examPoolCacheKey('y2'),
    schema: y2PoolSchema,
    timeoutMs: cacheTimeoutMs,
    loadFromDb: () => queryExamY2Pool(executor),
  });

  const open = await loadCachedPool({
    redis,
    logger,
    key: examPoolCacheKey('open'),
    schema: openPoolSchema,
    timeoutMs: cacheTimeoutMs,
    loadFromDb: () => queryExamOpenPool(executor),
  });

  return { y1, y2, open };
}

export async function invalidateExamPools({
  redis,
  logger,
  cacheTimeoutMs = CACHE_OP_TIMEOUT_MS,
}: ExamPoolCacheDeps): Promise<void> {
  for (const key of examPoolCacheKeys()) {
    await invalidateCache({
      redis,
      logger,
      key,
      timeoutMs: cacheTimeoutMs,
    });
  }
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
