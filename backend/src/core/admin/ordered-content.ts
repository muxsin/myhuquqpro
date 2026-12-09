import { sql } from 'drizzle-orm';
import { writeAudit } from '../audit/write-audit.js';
import { ADMIN_LOCK_NAMESPACE } from '../config/admin-content.js';
import { PG_ERROR, isPgError } from '../db/errors.js';
import { withTx } from '../db/tx.js';
import type { Executor, RootDatabase, Tx } from '../db/tx.js';
import { AppError } from '../http/app-error.js';
import type { Logger } from '../logger/logger.js';
import type { RevalidateEntity } from '../revalidate/tags.js';
import { revalidationTags } from '../revalidate/tags.js';
import type { Revalidator } from '../revalidate/revalidate.js';

export type AdminActor = { actorId: string; ip: string | null };

export type OrderedRow = { id: string; position: number };

export type OrderedRepository<Row extends OrderedRow, Create, Patch> = {
  list: (executor: Executor) => Promise<Row[]>;
  findById: (executor: Executor, id: string) => Promise<Row | undefined>;
  insert?: (tx: Tx, input: Create, position: number) => Promise<Row>;
  update: (tx: Tx, id: string, patch: Patch) => Promise<Row | undefined>;
  remove?: (tx: Tx, id: string) => Promise<void>;
  setPosition: (tx: Tx, id: string, position: number) => Promise<void>;
};

export type OrderedServiceDeps<Row extends OrderedRow, Create, Patch> = {
  db: RootDatabase;
  logger: Logger;
  revalidator?: Revalidator | undefined;
  entity: string;
  revalidateEntity: RevalidateEntity;
  repository: OrderedRepository<Row, Create, Patch>;
  check?: (tx: Tx, input: Create | Patch) => Promise<void>;
  afterWrite?: (tx: Tx) => Promise<void>;
  afterCommit?: () => Promise<void>;
};

export type OrderedService<Row extends OrderedRow, Create, Patch> = {
  list: () => Promise<Row[]>;
  create: (input: Create, actor: AdminActor) => Promise<Row>;
  update: (id: string, patch: Patch, actor: AdminActor) => Promise<Row>;
  remove: (id: string, actor: AdminActor) => Promise<void>;
  reorder: (ids: readonly string[], actor: AdminActor) => Promise<Row[]>;
};

export function createOrderedService<Row extends OrderedRow, Create, Patch>({
  db,
  logger,
  revalidator,
  entity,
  revalidateEntity,
  repository,
  check,
  afterWrite,
  afterCommit,
}: OrderedServiceDeps<Row, Create, Patch>): OrderedService<Row, Create, Patch> {
  async function lock(tx: Tx): Promise<void> {
    await tx.execute(
      sql`select pg_advisory_xact_lock(hashtext(${`${ADMIN_LOCK_NAMESPACE}:${entity}`}))`,
    );
  }

  async function finish(): Promise<void> {
    if (afterCommit) {
      try {
        await afterCommit();
      } catch (error) {
        logger.warn({ err: error, entity }, 'admin cache invalidation failed');
      }
    }
    if (!revalidator) return;
    const tags = revalidationTags(revalidateEntity);
    try {
      await revalidator.revalidateTags(tags);
    } catch (error) {
      logger.error({ err: error, tags }, 'front cache revalidation failed');
    }
  }

  return {
    async list() {
      return repository.list(db);
    },

    async create(input, actor) {
      const insert = repository.insert;
      if (!insert) throw new AppError('NOT_FOUND', 'Not found');
      let row: Row;
      try {
        row = await withTx(db, async (tx) => {
          await lock(tx);
          if (check) await check(tx, input);
          const existing = await repository.list(tx);
          const position = existing.reduce((max, item) => Math.max(max, item.position), 0) + 1;
          const created = await insert(tx, input, position);
          await afterWrite?.(tx);
          await writeAudit(tx, {
            actorId: actor.actorId,
            action: `${entity}.create`,
            entity,
            entityId: created.id,
            before: null,
            after: created,
            ip: actor.ip,
          });
          return created;
        });
      } catch (error) {
        if (isPgError(error, PG_ERROR.uniqueViolation)) {
          throw new AppError('CONFLICT', 'Already exists');
        }
        throw error;
      }
      await finish();
      return row;
    },

    async update(id, patch, actor) {
      const row = await withTx(db, async (tx) => {
        await lock(tx);
        const before = await repository.findById(tx, id);
        if (!before) throw new AppError('NOT_FOUND', 'Not found');
        if (check) await check(tx, patch);
        const updated = await repository.update(tx, id, patch);
        if (!updated) throw new AppError('NOT_FOUND', 'Not found');
        await afterWrite?.(tx);
        await writeAudit(tx, {
          actorId: actor.actorId,
          action: `${entity}.update`,
          entity,
          entityId: id,
          before,
          after: updated,
          ip: actor.ip,
        });
        return updated;
      });
      await finish();
      return row;
    },

    async remove(id, actor) {
      const remove = repository.remove;
      if (!remove) throw new AppError('NOT_FOUND', 'Not found');
      await withTx(db, async (tx) => {
        await lock(tx);
        const before = await repository.findById(tx, id);
        if (!before) throw new AppError('NOT_FOUND', 'Not found');
        await remove(tx, id);
        await afterWrite?.(tx);
        await writeAudit(tx, {
          actorId: actor.actorId,
          action: `${entity}.delete`,
          entity,
          entityId: id,
          before,
          after: null,
          ip: actor.ip,
        });
      });
      await finish();
    },

    async reorder(ids, actor) {
      const rows = await withTx(db, async (tx) => {
        await lock(tx);
        const current = await repository.list(tx);
        const known = new Set(current.map((row) => row.id));
        const complete =
          ids.length === current.length &&
          new Set(ids).size === ids.length &&
          ids.every((id) => known.has(id));
        if (!complete) {
          throw new AppError('VALIDATION_ERROR', 'ids must match the full list exactly', [
            { location: 'body', path: 'ids', message: 'ids must match the full list exactly' },
          ]);
        }
        for (const [index, id] of ids.entries()) {
          await repository.setPosition(tx, id, index + 1);
        }
        await afterWrite?.(tx);
        await writeAudit(tx, {
          actorId: actor.actorId,
          action: `${entity}.reorder`,
          entity,
          entityId: null,
          before: { ids: current.map((row) => row.id) },
          after: { ids },
          ip: actor.ip,
        });
        return repository.list(tx);
      });
      await finish();
      return rows;
    },
  };
}
