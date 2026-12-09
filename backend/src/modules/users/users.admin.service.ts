import { writeAudit } from '../../core/audit/write-audit.js';
import { revokeAllUserSessions } from '../../core/auth/refresh.js';
import { withTx } from '../../core/db/tx.js';
import type { RootDatabase, Tx } from '../../core/db/tx.js';
import { AppError } from '../../core/http/app-error.js';
import type { Logger } from '../../core/logger/logger.js';
import type { AdminActor } from '../pro/pro.admin.service.js';
import { listAdminUsers, lockUserForAdmin, setUserBlockedAt } from './users.admin.repository.js';
import type { AdminUserRow } from './users.admin.repository.js';
import type { AdminListUsersQuery, AdminUser, AdminUserList } from './users.admin.schema.js';
import { assertNotOwnerTarget } from './users.service.js';

export type OnUserBlocked = (userId: string) => void | Promise<void>;

export type UsersAdminServiceDeps = {
  db: RootDatabase;
  now?: (() => Date) | undefined;
  onBeforeCommit?: ((tx: Tx) => Promise<void>) | undefined;
  onUserBlocked?: OnUserBlocked | undefined;
  logger?: Logger | undefined;
};

export type UsersAdminService = {
  list(query: AdminListUsersQuery): Promise<AdminUserList>;
  block(userId: string, actor: AdminActor): Promise<AdminUser>;
  unblock(userId: string, actor: AdminActor): Promise<AdminUser>;
};

export function toAdminUser(row: AdminUserRow): AdminUser {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role,
    isOwner: row.isOwner,
    coins: row.coins,
    proUntil: row.proUntil?.toISOString() ?? null,
    status: row.blockedAt === null ? 'active' : 'blocked',
    blockedAt: row.blockedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
  };
}

export function createUsersAdminService({
  db,
  now,
  onBeforeCommit,
  onUserBlocked,
  logger,
}: UsersAdminServiceDeps): UsersAdminService {
  const currentNow = now ?? (() => new Date());

  async function notifyBlocked(userId: string): Promise<void> {
    if (!onUserBlocked) return;
    try {
      await onUserBlocked(userId);
    } catch (error) {
      logger?.error({ err: error, userId }, 'blocked user disconnect failed');
    }
  }

  return {
    async list(query) {
      const { rows, total } = await listAdminUsers(db, {
        q: query.q,
        role: query.role,
        status: query.status,
        limit: query.size,
        offset: (query.page - 1) * query.size,
      });
      return { items: rows.map(toAdminUser), total, page: query.page, size: query.size };
    },

    async block(userId, actor) {
      const blocked = await withTx(db, async (tx) => {
        const nowTime = currentNow();
        const target = await lockUserForAdmin(tx, userId);
        if (!target) {
          throw new AppError('NOT_FOUND', 'User not found');
        }
        if (target.id === actor.actorId) {
          throw new AppError('FORBIDDEN', 'You cannot block yourself');
        }
        assertNotOwnerTarget(target);
        const updated =
          target.blockedAt === null ? await setUserBlockedAt(tx, target.id, nowTime) : undefined;
        if (!updated) {
          throw new AppError('CONFLICT', 'User is already blocked');
        }
        await revokeAllUserSessions(tx, target.id, nowTime);

        await writeAudit(tx, {
          actorId: actor.actorId,
          action: 'user.block',
          entity: 'user',
          entityId: target.id,
          before: { blockedAt: null },
          after: { blockedAt: nowTime.toISOString() },
          ip: actor.ip,
        });

        if (onBeforeCommit) await onBeforeCommit(tx);

        return toAdminUser(updated);
      });
      await notifyBlocked(blocked.id);
      return blocked;
    },

    async unblock(userId, actor) {
      return withTx(db, async (tx) => {
        const target = await lockUserForAdmin(tx, userId);
        if (!target) {
          throw new AppError('NOT_FOUND', 'User not found');
        }
        const updated =
          target.blockedAt !== null ? await setUserBlockedAt(tx, target.id, null) : undefined;
        if (!updated || target.blockedAt === null) {
          throw new AppError('CONFLICT', 'User is not blocked');
        }

        await writeAudit(tx, {
          actorId: actor.actorId,
          action: 'user.unblock',
          entity: 'user',
          entityId: target.id,
          before: { blockedAt: target.blockedAt.toISOString() },
          after: { blockedAt: null },
          ip: actor.ip,
        });

        if (onBeforeCommit) await onBeforeCommit(tx);

        return toAdminUser(updated);
      });
    },
  };
}
