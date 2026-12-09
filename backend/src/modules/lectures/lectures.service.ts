import { writeAudit } from '../../core/audit/write-audit.js';
import { invalidateCache, invalidateCacheByPrefix } from '../../core/cache/json-cache.js';
import type { RedisHandle } from '../../core/cache/redis.js';
import {
  CACHE_OP_TIMEOUT_MS,
  LECTURES_ALL_CACHE_KEY,
  LECTURES_CACHE_PREFIX,
} from '../../core/config/constants.js';
import { withTx } from '../../core/db/tx.js';
import type { RootDatabase } from '../../core/db/tx.js';
import { AppError } from '../../core/http/app-error.js';
import type { Logger } from '../../core/logger/logger.js';
import type { Revalidator } from '../../core/revalidate/revalidate.js';
import { revalidationTags } from '../../core/revalidate/tags.js';
import {
  deleteLectureById,
  findAdminLectures,
  findLectureById,
  findLecturesByTopic,
  insertLecture,
  lockTopic,
  nextLecturePosition,
  setLecturePosition,
  updateLectureById,
} from './lectures.repository.js';
import type { LectureRow } from './lectures.repository.js';
import type {
  AdminDeleteLectureResponse,
  AdminLectureDto,
  AdminLectureListResponse,
  AdminLectureResponse,
  AdminListLecturesQuery,
  AdminReorderLecturesResponse,
  CreateLectureBody,
  ReorderLecturesBody,
  UpdateLectureBody,
} from './lectures.schema.js';

export type AdminActorContext = { actorId: string; ip: string | null };

export type LecturesServiceDeps = {
  db: RootDatabase;
  redis: RedisHandle | null;
  logger: Logger;
  revalidator?: Revalidator | undefined;
  cacheTimeoutMs?: number | undefined;
};

export type LecturesService = {
  list: (query: AdminListLecturesQuery) => Promise<AdminLectureListResponse>;
  getById: (id: string) => Promise<AdminLectureResponse>;
  create: (body: CreateLectureBody, actor: AdminActorContext) => Promise<AdminLectureResponse>;
  update: (
    id: string,
    body: UpdateLectureBody,
    actor: AdminActorContext,
  ) => Promise<AdminLectureResponse>;
  remove: (id: string, actor: AdminActorContext) => Promise<AdminDeleteLectureResponse>;
  reorder: (
    body: ReorderLecturesBody,
    actor: AdminActorContext,
  ) => Promise<AdminReorderLecturesResponse>;
};

function toDto(row: LectureRow): AdminLectureDto {
  return {
    id: row.id,
    topicId: row.topicId,
    position: row.position,
    heading: row.heading,
    body: row.body,
  };
}

function notFound(): AppError {
  return new AppError('NOT_FOUND', 'Lecture not found');
}

export function createLecturesService({
  db,
  redis,
  logger,
  revalidator,
  cacheTimeoutMs = CACHE_OP_TIMEOUT_MS,
}: LecturesServiceDeps): LecturesService {
  async function afterWrite(): Promise<void> {
    await Promise.all([
      invalidateCache({ redis, logger, key: LECTURES_ALL_CACHE_KEY, timeoutMs: cacheTimeoutMs }),
      invalidateCacheByPrefix({
        redis,
        logger,
        prefix: LECTURES_CACHE_PREFIX,
        timeoutMs: cacheTimeoutMs,
      }),
    ]);
    if (!revalidator) return;
    const tags = revalidationTags('lecture');
    try {
      await revalidator.revalidateTags(tags);
    } catch (error) {
      logger.error({ err: error, tags }, 'front cache revalidation failed');
    }
  }

  return {
    async list(query) {
      const { rows, total } = await findAdminLectures(db, query);
      return { items: rows, total, page: query.page, size: query.size };
    },

    async getById(id) {
      const row = await findLectureById(db, id);
      if (!row) throw notFound();
      return { lecture: toDto(row) };
    },

    async create(body, actor) {
      const row = await withTx(db, async (tx) => {
        if (!(await lockTopic(tx, body.topicId))) {
          throw new AppError('VALIDATION_ERROR', 'Invalid input', [
            { location: 'body', path: 'topicId', message: 'Topic does not exist' },
          ]);
        }
        const position = await nextLecturePosition(tx, body.topicId);
        const created = await insertLecture(tx, { ...body, position });
        await writeAudit(tx, {
          actorId: actor.actorId,
          action: 'lecture.create',
          entity: 'lecture',
          entityId: created.id,
          after: toDto(created),
          ip: actor.ip,
        });
        return created;
      });
      await afterWrite();
      return { lecture: toDto(row) };
    },

    async update(id, body, actor) {
      const row = await withTx(db, async (tx) => {
        const existing = await findLectureById(tx, id);
        if (!existing) throw notFound();
        const updated = await updateLectureById(tx, id, body);
        if (!updated) throw notFound();
        await writeAudit(tx, {
          actorId: actor.actorId,
          action: 'lecture.update',
          entity: 'lecture',
          entityId: id,
          before: toDto(existing),
          after: toDto(updated),
          ip: actor.ip,
        });
        return updated;
      });
      await afterWrite();
      return { lecture: toDto(row) };
    },

    async remove(id, actor) {
      await withTx(db, async (tx) => {
        const existing = await findLectureById(tx, id);
        if (!existing) throw notFound();
        await lockTopic(tx, existing.topicId);
        if (!(await deleteLectureById(tx, id))) throw notFound();
        await writeAudit(tx, {
          actorId: actor.actorId,
          action: 'lecture.delete',
          entity: 'lecture',
          entityId: id,
          before: toDto(existing),
          ip: actor.ip,
        });
      });
      await afterWrite();
      return { ok: true };
    },

    async reorder(body, actor) {
      const items = await withTx(db, async (tx) => {
        if (!(await lockTopic(tx, body.topicId))) {
          throw new AppError('NOT_FOUND', 'Topic not found');
        }
        const current = await findLecturesByTopic(tx, body.topicId);
        const currentIds = new Set(current.map((row) => row.id));
        const requested = new Set(body.ids);
        const matches =
          requested.size === body.ids.length &&
          requested.size === currentIds.size &&
          body.ids.every((id) => currentIds.has(id));
        if (!matches) {
          throw new AppError('VALIDATION_ERROR', 'Invalid input', [
            {
              location: 'body',
              path: 'ids',
              message: 'ids must list every lecture of the topic exactly once',
            },
          ]);
        }
        for (const [index, id] of body.ids.entries()) {
          await setLecturePosition(tx, id, index + 1);
        }
        await writeAudit(tx, {
          actorId: actor.actorId,
          action: 'lecture.reorder',
          entity: 'lecture',
          entityId: body.topicId,
          before: { ids: current.map((row) => row.id) },
          after: { ids: body.ids },
          ip: actor.ip,
        });
        return findLecturesByTopic(tx, body.topicId);
      });
      await afterWrite();
      return { items };
    },
  };
}
