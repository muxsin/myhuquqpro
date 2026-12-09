import { and, desc, eq, gte, lte, sql } from 'drizzle-orm';
import type { SQL } from 'drizzle-orm';
import { auditLog } from '../../core/db/schema/audit.js';
import { users } from '../../core/db/schema/accounts.js';
import type { Executor } from '../../core/db/tx.js';

export type AuditCursor = { ts: string; id: string };

export type AuditLogFilters = {
  actorId?: string | undefined;
  entity?: string | undefined;
  action?: string | undefined;
  from?: Date | undefined;
  to?: Date | undefined;
  after?: AuditCursor | undefined;
};

export type AuditLogRow = {
  id: string;
  actorId: string | null;
  actorName: string | null;
  action: string;
  entity: string;
  entityId: string | null;
  before: unknown;
  after: unknown;
  ip: string | null;
  createdAt: Date;
  cursorTs: string;
};

const CURSOR_TS_FORMAT = 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"';

export function createAuditLogRepository(db: Executor) {
  return {
    async list(filters: AuditLogFilters, limit: number): Promise<AuditLogRow[]> {
      const conditions: (SQL | undefined)[] = [
        filters.actorId ? eq(auditLog.actorId, filters.actorId) : undefined,
        filters.entity ? eq(auditLog.entity, filters.entity) : undefined,
        filters.action ? eq(auditLog.action, filters.action) : undefined,
        filters.from ? gte(auditLog.createdAt, filters.from) : undefined,
        filters.to ? lte(auditLog.createdAt, filters.to) : undefined,
        filters.after
          ? sql`(${auditLog.createdAt}, ${auditLog.id}) < (${filters.after.ts}::timestamptz, ${filters.after.id}::uuid)`
          : undefined,
      ];

      return db
        .select({
          id: auditLog.id,
          actorId: auditLog.actorId,
          actorName: users.name,
          action: auditLog.action,
          entity: auditLog.entity,
          entityId: auditLog.entityId,
          before: auditLog.before,
          after: auditLog.after,
          ip: auditLog.ip,
          createdAt: auditLog.createdAt,
          cursorTs: sql<string>`to_char(${auditLog.createdAt} at time zone 'UTC', ${CURSOR_TS_FORMAT})`,
        })
        .from(auditLog)
        .leftJoin(users, eq(users.id, auditLog.actorId))
        .where(and(...conditions))
        .orderBy(desc(auditLog.createdAt), desc(auditLog.id))
        .limit(limit);
    },
  };
}

export type AuditLogRepository = ReturnType<typeof createAuditLogRepository>;
