import { randomUUID } from 'node:crypto';
import { writeAudit } from '../../core/audit/write-audit.js';
import { invalidateCache, invalidateCacheByPrefix } from '../../core/cache/json-cache.js';
import type { RedisHandle } from '../../core/cache/redis.js';
import {
  CACHE_OP_TIMEOUT_MS,
  EXAM_POOL_CACHE_PREFIX,
  TOPICS_CACHE_KEY,
} from '../../core/config/constants.js';
import {
  QUESTION_GENERATED_ID_PREFIX,
  QUESTION_READ_ONLY_BANK,
} from '../../core/config/questions.js';
import { PG_ERROR, isPgError } from '../../core/db/errors.js';
import { withTx } from '../../core/db/tx.js';
import type { Executor, RootDatabase } from '../../core/db/tx.js';
import { AppError } from '../../core/http/app-error.js';
import type { Logger } from '../../core/logger/logger.js';
import type { Revalidator } from '../../core/revalidate/revalidate.js';
import { revalidationTags } from '../../core/revalidate/tags.js';
import { planImport, summarizePlan } from './questions.import.js';
import { itemToValues, rowToComparable, toDto } from './questions.mapper.js';
import {
  findAdminQuestions,
  findExistingScenarioSetIds,
  findExistingTopicIds,
  findExportQuestions,
  findQuestionById,
  insertQuestion,
  softDeleteQuestionById,
  updateQuestionById,
  upsertQuestions,
} from './questions.repository.js';
import type { QuestionRow } from './questions.repository.js';
import { questionItemSchema } from './questions.schema.js';
import type {
  AdminDeleteQuestionResponse,
  AdminListQuestionsQuery,
  AdminQuestionListResponse,
  AdminQuestionResponse,
  CreateQuestionBody,
  ExportQuestionsQuery,
  ImportQuestionsResponse,
  QuestionExportResponse,
  QuestionItem,
  UpdateQuestionBody,
} from './questions.schema.js';

export type AdminActorContext = { actorId: string; ip: string | null };

export type QuestionsServiceDeps = {
  db: RootDatabase;
  redis: RedisHandle | null;
  logger: Logger;
  revalidator?: Revalidator | undefined;
  now?: (() => Date) | undefined;
  cacheTimeoutMs?: number | undefined;
};

export type QuestionsService = {
  adminList: (query: AdminListQuestionsQuery) => Promise<AdminQuestionListResponse>;
  adminGetById: (id: string) => Promise<AdminQuestionResponse>;
  adminCreate: (
    body: CreateQuestionBody,
    actor: AdminActorContext,
  ) => Promise<AdminQuestionResponse>;
  adminUpdate: (
    id: string,
    body: UpdateQuestionBody,
    actor: AdminActorContext,
  ) => Promise<AdminQuestionResponse>;
  adminDelete: (id: string, actor: AdminActorContext) => Promise<AdminDeleteQuestionResponse>;
  adminExport: (query: ExportQuestionsQuery) => Promise<QuestionExportResponse>;
  adminImport: (
    rawItems: readonly unknown[],
    dryRun: boolean,
    actor: AdminActorContext,
  ) => Promise<ImportQuestionsResponse>;
};

function assertWritable(row: QuestionRow): void {
  if (row.bank === QUESTION_READ_ONLY_BANK) {
    throw new AppError('CONFLICT', 'Questions in the legal_en bank are read-only');
  }
}

function invalidField(path: string, message: string): AppError {
  return new AppError('VALIDATION_ERROR', 'Invalid input', [{ location: 'body', path, message }]);
}

async function assertReferences(
  executor: Executor,
  topicId: string,
  scenarioSetId: string | null,
): Promise<void> {
  const topicIds = await findExistingTopicIds(executor, [topicId]);
  if (!topicIds.has(topicId)) throw invalidField('topicId', 'Topic does not exist');
  if (scenarioSetId === null) return;
  const sets = await findExistingScenarioSetIds(executor, [scenarioSetId]);
  if (!sets.has(scenarioSetId)) throw invalidField('scenarioSetId', 'Scenario set does not exist');
}

export function createQuestionsService({
  db,
  redis,
  logger,
  revalidator,
  now = () => new Date(),
  cacheTimeoutMs = CACHE_OP_TIMEOUT_MS,
}: QuestionsServiceDeps): QuestionsService {
  async function afterWrite(): Promise<void> {
    await Promise.all([
      invalidateCacheByPrefix({
        redis,
        logger,
        prefix: EXAM_POOL_CACHE_PREFIX,
        timeoutMs: cacheTimeoutMs,
      }),
      invalidateCache({ redis, logger, key: TOPICS_CACHE_KEY, timeoutMs: cacheTimeoutMs }),
    ]);
    if (!revalidator) return;
    const tags = revalidationTags('topic');
    try {
      await revalidator.revalidateTags(tags);
    } catch (error) {
      logger.error({ err: error, tags }, 'front cache revalidation failed');
    }
  }

  return {
    async adminList(query) {
      const { rows, total } = await findAdminQuestions(db, query);
      return { items: rows.map(toDto), total, page: query.page, size: query.size };
    },

    async adminGetById(id) {
      const row = await findQuestionById(db, id);
      if (!row) throw new AppError('NOT_FOUND', 'Question not found');
      return { question: toDto(row) };
    },

    async adminCreate(body, actor) {
      const id = body.id ?? `${QUESTION_GENERATED_ID_PREFIX}${randomUUID()}`;
      const row = await withTx(db, async (tx) => {
        await assertReferences(tx, body.topicId, body.scenarioSetId);
        let created: QuestionRow;
        try {
          created = await insertQuestion(tx, id, itemToValues(body));
        } catch (error) {
          if (isPgError(error, PG_ERROR.uniqueViolation)) {
            throw new AppError('CONFLICT', 'Question id already exists');
          }
          throw error;
        }
        await writeAudit(tx, {
          actorId: actor.actorId,
          action: 'question.create',
          entity: 'question',
          entityId: created.id,
          after: rowToComparable(created),
          ip: actor.ip,
        });
        return created;
      });
      await afterWrite();
      return { question: toDto(row) };
    },

    async adminUpdate(id, body, actor) {
      const row = await withTx(db, async (tx) => {
        const existing = await findQuestionById(tx, id);
        if (!existing) throw new AppError('NOT_FOUND', 'Question not found');
        assertWritable(existing);

        const parsed = questionItemSchema.safeParse({ ...rowToComparable(existing), ...body });
        if (!parsed.success) {
          throw new AppError(
            'VALIDATION_ERROR',
            'Invalid input',
            parsed.error.issues.map((issue) => ({
              location: 'body',
              path: issue.path.join('.'),
              message: issue.message,
            })),
          );
        }
        await assertReferences(tx, parsed.data.topicId, parsed.data.scenarioSetId);

        const updated = await updateQuestionById(tx, id, itemToValues(parsed.data), now());
        if (!updated) throw new AppError('NOT_FOUND', 'Question not found');
        await writeAudit(tx, {
          actorId: actor.actorId,
          action: 'question.update',
          entity: 'question',
          entityId: id,
          before: rowToComparable(existing),
          after: rowToComparable(updated),
          ip: actor.ip,
        });
        return updated;
      });
      await afterWrite();
      return { question: toDto(row) };
    },

    async adminDelete(id, actor) {
      await withTx(db, async (tx) => {
        const existing = await findQuestionById(tx, id);
        if (!existing) throw new AppError('NOT_FOUND', 'Question not found');
        assertWritable(existing);
        const deleted = await softDeleteQuestionById(tx, id, now());
        if (!deleted) throw new AppError('NOT_FOUND', 'Question not found');
        await writeAudit(tx, {
          actorId: actor.actorId,
          action: 'question.delete',
          entity: 'question',
          entityId: id,
          before: rowToComparable(existing),
          ip: actor.ip,
        });
      });
      await afterWrite();
      return { ok: true };
    },

    async adminExport(query) {
      const rows = await findExportQuestions(db, query);
      const items: QuestionItem[] = [];
      for (const row of rows) {
        const parsed = questionItemSchema.safeParse(rowToComparable(row));
        if (parsed.success) {
          items.push(parsed.data);
        } else {
          logger.warn({ questionId: row.id }, 'question skipped in export: fails item schema');
        }
      }
      return { items };
    },

    async adminImport(rawItems, dryRun, actor) {
      if (dryRun) {
        return summarizePlan(await planImport(db, rawItems), false);
      }
      const result = await withTx(db, async (tx) => {
        const plan = await planImport(tx, rawItems);
        if (plan.errors.length > 0) {
          throw new AppError('VALIDATION_ERROR', 'Import has errors', summarizePlan(plan, false));
        }
        const changed = [...plan.creates, ...plan.updates];
        if (changed.length > 0) {
          await upsertQuestions(tx, changed, now());
          await writeAudit(tx, {
            actorId: actor.actorId,
            action: 'question.import',
            entity: 'question',
            after: {
              create: plan.creates.length,
              update: plan.updates.length,
              unchanged: plan.unchanged,
              ids: changed.map((row) => row.id),
            },
            ip: actor.ip,
          });
        }
        return summarizePlan(plan, true);
      });
      if (result.create + result.update > 0) await afterWrite();
      return result;
    },
  };
}
