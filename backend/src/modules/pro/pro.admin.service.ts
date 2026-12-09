import { writeAudit } from '../../core/audit/write-audit.js';
import type { ProCode } from '../../core/db/schema/pro.js';
import { withTx } from '../../core/db/tx.js';
import type { RootDatabase, Tx } from '../../core/db/tx.js';
import { AppError } from '../../core/http/app-error.js';
import { listProCodes, lockProCodeById, revokeProCodeById } from './pro.admin.repository.js';
import type { ProCodeState } from './pro.admin.repository.js';
import type {
  AdminCreateProCodeBody,
  AdminCreatedProCode,
  AdminListProCodesQuery,
  AdminProCode,
  AdminProCodeList,
} from './pro.admin.schema.js';
import { createProService } from './pro.service.js';

export type AdminActor = { actorId: string; ip: string | null };

export type ProAdminServiceDeps = {
  db: RootDatabase;
  now?: (() => Date) | undefined;
  onBeforeCommit?: ((tx: Tx) => Promise<void>) | undefined;
};

export type ProAdminService = {
  createCode(input: AdminCreateProCodeBody, actor: AdminActor): Promise<AdminCreatedProCode>;
  listCodes(query: AdminListProCodesQuery): Promise<AdminProCodeList>;
  revokeCode(codeId: string, actor: AdminActor): Promise<AdminProCode>;
};

type ProCodeView = Omit<ProCode, 'codeHash' | 'createdBy'>;

export function proCodeState(code: ProCodeView, now: Date): ProCodeState {
  if (code.revokedAt !== null) return 'revoked';
  if (code.expiresAt !== null && code.expiresAt.getTime() <= now.getTime()) return 'expired';
  if (code.usesCount >= code.maxUses) return 'used';
  return 'active';
}

function toAdminProCode(code: ProCodeView, now: Date): AdminProCode {
  return {
    id: code.id,
    codeHint: code.codeHint,
    durationDays: code.durationDays,
    maxUses: code.maxUses,
    usesCount: code.usesCount,
    expiresAt: code.expiresAt?.toISOString() ?? null,
    note: code.note,
    state: proCodeState(code, now),
    createdAt: code.createdAt.toISOString(),
    revokedAt: code.revokedAt?.toISOString() ?? null,
  };
}

function codeAuditSnapshot(code: ProCodeView) {
  return {
    codeHint: code.codeHint,
    durationDays: code.durationDays,
    maxUses: code.maxUses,
    usesCount: code.usesCount,
    expiresAt: code.expiresAt?.toISOString() ?? null,
    note: code.note,
    revokedAt: code.revokedAt?.toISOString() ?? null,
  };
}

export function createProAdminService({
  db,
  now,
  onBeforeCommit,
}: ProAdminServiceDeps): ProAdminService {
  const currentNow = now ?? (() => new Date());
  const proService = createProService({ db, now });

  return {
    async createCode(input, actor) {
      const nowTime = currentNow();
      const expiresAt = input.expiresAt ? new Date(input.expiresAt) : null;
      if (expiresAt !== null && expiresAt.getTime() <= nowTime.getTime()) {
        throw new AppError('VALIDATION_ERROR', 'Invalid input', [
          { location: 'body', path: 'expiresAt', message: 'expiresAt must be in the future' },
        ]);
      }

      return withTx(db, async (tx) => {
        const created = await proService.createCode(
          {
            durationDays: input.durationDays,
            maxUses: input.maxUses,
            expiresAt,
            note: input.note ?? null,
            createdBy: actor.actorId,
          },
          tx,
        );
        const view: ProCodeView = {
          id: created.id,
          codeHint: created.codeHint,
          durationDays: created.durationDays,
          maxUses: created.maxUses,
          usesCount: 0,
          expiresAt: created.expiresAt,
          note: created.note,
          createdAt: created.createdAt,
          revokedAt: null,
        };

        await writeAudit(tx, {
          actorId: actor.actorId,
          action: 'pro_code.create',
          entity: 'pro_code',
          entityId: created.id,
          before: null,
          after: codeAuditSnapshot(view),
          ip: actor.ip,
        });

        if (onBeforeCommit) await onBeforeCommit(tx);

        return { ...toAdminProCode(view, nowTime), code: created.code };
      });
    },

    async listCodes(query) {
      const nowTime = currentNow();
      const { rows, total } = await listProCodes(db, {
        state: query.status,
        now: nowTime,
        limit: query.size,
        offset: (query.page - 1) * query.size,
      });
      return {
        items: rows.map((row) => toAdminProCode(row, nowTime)),
        total,
        page: query.page,
        size: query.size,
      };
    },

    async revokeCode(codeId, actor) {
      return withTx(db, async (tx) => {
        const nowTime = currentNow();
        const existing = await lockProCodeById(tx, codeId);
        if (!existing) {
          throw new AppError('NOT_FOUND', 'PRO code not found');
        }
        const revoked =
          existing.revokedAt === null ? await revokeProCodeById(tx, codeId, nowTime) : undefined;
        if (!revoked) {
          throw new AppError('CONFLICT', 'PRO code is already revoked');
        }

        await writeAudit(tx, {
          actorId: actor.actorId,
          action: 'pro_code.revoke',
          entity: 'pro_code',
          entityId: codeId,
          before: codeAuditSnapshot(existing),
          after: codeAuditSnapshot(revoked),
          ip: actor.ip,
        });

        if (onBeforeCommit) await onBeforeCommit(tx);

        return toAdminProCode(revoked, nowTime);
      });
    },
  };
}
