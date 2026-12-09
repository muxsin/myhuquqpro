import { writeAudit } from '../../core/audit/write-audit.js';
import { createCache } from '../../core/cache/cache.js';
import { CACHE_KEYS, courseLecturesCacheKey } from '../../core/cache/keys.js';
import type { RedisHandle } from '../../core/cache/redis.js';
import { CACHE_OP_TIMEOUT_MS } from '../../core/config/constants.js';
import { PG_ERROR, isPgError } from '../../core/db/errors.js';
import type { Topic } from '../../core/db/schema/content.js';
import { withTx } from '../../core/db/tx.js';
import type { RootDatabase } from '../../core/db/tx.js';
import { AppError } from '../../core/http/app-error.js';
import type { Logger } from '../../core/logger/logger.js';
import type { Revalidator } from '../../core/revalidate/revalidate.js';
import { revalidationTags } from '../../core/revalidate/tags.js';
import {
  countTopicDependents,
  deleteTopicById,
  findAdminTopicById,
  findAdminTopics,
  findTopicRowById,
  insertTopic,
  updateTopicById,
} from './topics.admin.repository.js';
import type { AdminTopicRow } from './topics.admin.repository.js';
import type {
  AdminDeleteTopicResponse,
  AdminTopicDto,
  AdminTopicListResponse,
  AdminTopicResponse,
  CreateTopicBody,
  UpdateTopicBody,
} from './topics.admin.schema.js';

export type AdminActorContext = { actorId: string; ip: string | null };

export type AdminTopicsServiceDeps = {
  db: RootDatabase;
  redis: RedisHandle | null;
  logger: Logger;
  revalidator?: Revalidator | undefined;
  cacheTimeoutMs?: number | undefined;
};

export type AdminTopicsService = {
  list: () => Promise<AdminTopicListResponse>;
  getById: (id: string) => Promise<AdminTopicResponse>;
  create: (body: CreateTopicBody, actor: AdminActorContext) => Promise<AdminTopicResponse>;
  update: (
    id: string,
    body: UpdateTopicBody,
    actor: AdminActorContext,
  ) => Promise<AdminTopicResponse>;
  remove: (id: string, actor: AdminActorContext) => Promise<AdminDeleteTopicResponse>;
};

function snapshot(row: Topic) {
  return {
    id: row.id,
    sort: row.sort,
    icon: row.icon,
    name: row.name,
    description: row.description,
  };
}

function toDto(row: AdminTopicRow): AdminTopicDto {
  return { ...snapshot(row), questionCount: row.questionCount, lectureCount: row.lectureCount };
}

export function createAdminTopicsService({
  db,
  redis,
  logger,
  revalidator,
  cacheTimeoutMs = CACHE_OP_TIMEOUT_MS,
}: AdminTopicsServiceDeps): AdminTopicsService {
  const cache = createCache({ redis, logger, timeoutMs: cacheTimeoutMs });

  async function afterWrite(topicId: string): Promise<void> {
    await Promise.all([
      cache.invalidateKey(CACHE_KEYS.topicsList),
      cache.invalidateKey(courseLecturesCacheKey(topicId)),
      cache.invalidateKey(CACHE_KEYS.lecturesAll),
      cache.invalidateKey(CACHE_KEYS.videosAll),
    ]);
    if (!revalidator) return;
    const tags = revalidationTags('topic');
    try {
      await revalidator.revalidateTags(tags);
    } catch (error) {
      logger.error({ err: error, tags }, 'front cache revalidation failed');
    }
  }

  async function loadDto(id: string): Promise<AdminTopicDto> {
    const row = await findAdminTopicById(db, id);
    if (!row) throw new AppError('NOT_FOUND', 'Topic not found');
    return toDto(row);
  }

  return {
    async list() {
      const rows = await findAdminTopics(db);
      return { items: rows.map(toDto) };
    },

    async getById(id) {
      return { topic: await loadDto(id) };
    },

    async create(body, actor) {
      await withTx(db, async (tx) => {
        let created: Topic;
        try {
          const { id, ...values } = body;
          created = await insertTopic(tx, id, values);
        } catch (error) {
          if (isPgError(error, PG_ERROR.uniqueViolation)) {
            throw new AppError('CONFLICT', 'Topic id already exists');
          }
          throw error;
        }
        await writeAudit(tx, {
          actorId: actor.actorId,
          action: 'topic.create',
          entity: 'topic',
          entityId: created.id,
          after: snapshot(created),
          ip: actor.ip,
        });
      });
      await afterWrite(body.id);
      return { topic: await loadDto(body.id) };
    },

    async update(id, body, actor) {
      await withTx(db, async (tx) => {
        const existing = await findTopicRowById(tx, id);
        if (!existing) throw new AppError('NOT_FOUND', 'Topic not found');
        const updated = await updateTopicById(tx, id, body);
        if (!updated) throw new AppError('NOT_FOUND', 'Topic not found');
        await writeAudit(tx, {
          actorId: actor.actorId,
          action: 'topic.update',
          entity: 'topic',
          entityId: id,
          before: snapshot(existing),
          after: snapshot(updated),
          ip: actor.ip,
        });
      });
      await afterWrite(id);
      return { topic: await loadDto(id) };
    },

    async remove(id, actor) {
      await withTx(db, async (tx) => {
        const existing = await findTopicRowById(tx, id);
        if (!existing) throw new AppError('NOT_FOUND', 'Topic not found');
        const dependents = await countTopicDependents(tx, id);
        if (dependents.questions + dependents.scenarioSets + dependents.lectures > 0) {
          throw new AppError('CONFLICT', 'Topic still has questions or lectures', dependents);
        }
        try {
          if (!(await deleteTopicById(tx, id))) throw new AppError('NOT_FOUND', 'Topic not found');
        } catch (error) {
          if (isPgError(error, PG_ERROR.foreignKeyViolation)) {
            throw new AppError('CONFLICT', 'Topic is still referenced');
          }
          throw error;
        }
        await writeAudit(tx, {
          actorId: actor.actorId,
          action: 'topic.delete',
          entity: 'topic',
          entityId: id,
          before: snapshot(existing),
          ip: actor.ip,
        });
      });
      await afterWrite(id);
      return { ok: true };
    },
  };
}
