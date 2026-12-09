import { z } from 'zod';
import { AUDIT_LOG_PAGE_SIZE } from '../../core/config/admin.js';
import { AppError } from '../../core/http/app-error.js';
import type { AuditCursor, AuditLogRepository } from './audit-log.repository.js';
import type { AuditLogQuery, AuditLogResponse } from './audit-log.schema.js';

const cursorSchema = z.object({
  ts: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{6}Z$/),
  id: z.uuid(),
});

function encodeCursor(cursor: AuditCursor): string {
  return Buffer.from(JSON.stringify(cursor), 'utf8').toString('base64url');
}

function decodeCursor(raw: string): AuditCursor {
  try {
    return cursorSchema.parse(JSON.parse(Buffer.from(raw, 'base64url').toString('utf8')));
  } catch {
    throw new AppError('VALIDATION_ERROR', 'Invalid input', [
      { location: 'query', path: 'cursor', message: 'Invalid cursor' },
    ]);
  }
}

export function createAuditLogService(repository: AuditLogRepository) {
  return {
    async list(query: AuditLogQuery): Promise<AuditLogResponse> {
      const rows = await repository.list(
        {
          actorId: query.actorId,
          entity: query.entity,
          action: query.action,
          from: query.from ? new Date(query.from) : undefined,
          to: query.to ? new Date(query.to) : undefined,
          after: query.cursor ? decodeCursor(query.cursor) : undefined,
        },
        AUDIT_LOG_PAGE_SIZE + 1,
      );

      const page = rows.slice(0, AUDIT_LOG_PAGE_SIZE);
      const last = page.at(-1);
      const nextCursor =
        rows.length > AUDIT_LOG_PAGE_SIZE && last
          ? encodeCursor({ ts: last.cursorTs, id: last.id })
          : null;

      return {
        items: page.map((row) => ({
          id: row.id,
          actorId: row.actorId,
          actorName: row.actorName,
          action: row.action,
          entity: row.entity,
          entityId: row.entityId,
          before: row.before ?? null,
          after: row.after ?? null,
          ip: row.ip,
          createdAt: row.createdAt.toISOString(),
        })),
        nextCursor,
      };
    },
  };
}

export type AuditLogService = ReturnType<typeof createAuditLogService>;
