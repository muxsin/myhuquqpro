import { z } from 'zod';
import { AUDIT_CURSOR_MAX, AUDIT_FILTER_MAX } from '../../core/config/admin.js';

const filter = z.string().trim().min(1).max(AUDIT_FILTER_MAX);

export const auditLogQuerySchema = z
  .object({
    actorId: z.uuid().optional(),
    entity: filter.optional(),
    action: filter.optional(),
    from: z.iso.datetime({ offset: true }).optional(),
    to: z.iso.datetime({ offset: true }).optional(),
    cursor: z.string().min(1).max(AUDIT_CURSOR_MAX).optional(),
  })
  .refine((q) => !q.from || !q.to || new Date(q.from) <= new Date(q.to), {
    path: ['to'],
    error: 'to must not be before from',
  });
export type AuditLogQuery = z.infer<typeof auditLogQuerySchema>;

export const auditLogItemSchema = z.object({
  id: z.uuid(),
  actorId: z.uuid().nullable(),
  actorName: z.string().nullable(),
  action: z.string(),
  entity: z.string(),
  entityId: z.string().nullable(),
  before: z.unknown().nullable(),
  after: z.unknown().nullable(),
  ip: z.string().nullable(),
  createdAt: z.iso.datetime(),
});
export type AuditLogItem = z.infer<typeof auditLogItemSchema>;

export const auditLogResponseSchema = z.object({
  items: z.array(auditLogItemSchema),
  nextCursor: z.string().nullable(),
});
export type AuditLogResponse = z.infer<typeof auditLogResponseSchema>;
