import { writeAudit } from '../../core/audit/write-audit.js';
import { MS_PER_DAY } from '../../core/config/constants.js';
import { withTx } from '../../core/db/tx.js';
import type { RootDatabase, Tx } from '../../core/db/tx.js';
import { AppError } from '../../core/http/app-error.js';
import { lockUserForAdminPro } from './pro.admin.repository.js';
import type { AdminSetUserProBody, AdminSetUserProResponse } from './pro.admin.schema.js';
import type { AdminActor } from './pro.admin.service.js';
import { insertProEvent, updateUserProUntil } from './pro.repository.js';
import { extendProUntil } from './pro.service.js';

export type ProAdminGrantServiceDeps = {
  db: RootDatabase;
  now?: (() => Date) | undefined;
  onBeforeCommit?: ((tx: Tx) => Promise<void>) | undefined;
};

export type ProAdminGrantService = {
  setUserPro(
    userId: string,
    input: AdminSetUserProBody,
    actor: AdminActor,
  ): Promise<AdminSetUserProResponse>;
};

export function reduceProUntil(currentProUntil: Date, days: number, now: Date): Date {
  return new Date(Math.max(currentProUntil.getTime() - days * MS_PER_DAY, now.getTime()));
}

export function revokedWholeDays(before: Date, after: Date): number {
  return Math.ceil((before.getTime() - after.getTime()) / MS_PER_DAY);
}

export function createProAdminGrantService({
  db,
  now,
  onBeforeCommit,
}: ProAdminGrantServiceDeps): ProAdminGrantService {
  const currentNow = now ?? (() => new Date());

  return {
    async setUserPro(userId, input, actor) {
      return withTx(db, async (tx) => {
        const nowTime = currentNow();
        const target = await lockUserForAdminPro(tx, userId);
        if (!target) {
          throw new AppError('NOT_FOUND', 'User not found');
        }
        let nextProUntil: Date;
        let days: number;
        if (input.action === 'grant') {
          if (target.blockedAt !== null) {
            throw new AppError('CONFLICT', 'User is blocked');
          }
          nextProUntil = extendProUntil(target.proUntil, input.days, nowTime);
          days = input.days;
        } else {
          if (target.proUntil === null || target.proUntil.getTime() <= nowTime.getTime()) {
            throw new AppError('CONFLICT', 'User has no active PRO');
          }
          nextProUntil = reduceProUntil(target.proUntil, input.days, nowTime);
          days = -revokedWholeDays(target.proUntil, nextProUntil);
        }

        await updateUserProUntil(tx, target.id, nextProUntil);
        await insertProEvent(tx, {
          userId: target.id,
          source: 'admin',
          codeId: null,
          days,
          proUntilAfter: nextProUntil,
          createdBy: actor.actorId,
        });
        await writeAudit(tx, {
          actorId: actor.actorId,
          action: input.action === 'grant' ? 'user.pro_grant' : 'user.pro_revoke',
          entity: 'user',
          entityId: target.id,
          before: { proUntil: target.proUntil?.toISOString() ?? null },
          after: { proUntil: nextProUntil.toISOString(), days },
          ip: actor.ip,
        });

        if (onBeforeCommit) await onBeforeCommit(tx);

        return { userId: target.id, proUntil: nextProUntil.toISOString(), days };
      });
    },
  };
}
