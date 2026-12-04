import { auditLog } from '../db/schema/audit.js';
import type { AuditEntry } from '../db/schema/audit.js';
import type { Tx } from '../db/tx.js';

export type AuditEntryInput = {
  actorId?: string | null | undefined;
  action: string;
  entity: string;
  entityId?: string | null | undefined;
  before?: unknown;
  after?: unknown;
  ip?: string | null | undefined;
};

export async function writeAudit(tx: Tx, entry: AuditEntryInput): Promise<AuditEntry> {
  const [row] = await tx
    .insert(auditLog)
    .values({
      actorId: entry.actorId ?? null,
      action: entry.action,
      entity: entry.entity,
      entityId: entry.entityId ?? null,
      before: entry.before ?? undefined,
      after: entry.after ?? undefined,
      ip: entry.ip ?? null,
    })
    .returning();

  if (!row) {
    throw new Error('Failed to write audit entry');
  }
  return row;
}
