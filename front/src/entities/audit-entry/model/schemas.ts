import { z } from 'zod';

export const AuditEntrySchema = z.object({
  id: z.string().min(1),
  actorId: z.string().min(1).nullable(),
  actorName: z.string().nullable(),
  action: z.string().min(1),
  entity: z.string().min(1),
  entityId: z.string().min(1).nullable(),
  before: z.json().nullable(),
  after: z.json().nullable(),
  ip: z.string().nullable(),
  createdAt: z.string().min(1),
});

export type AuditEntry = z.infer<typeof AuditEntrySchema>;

export const AuditLogResponseSchema = z.object({
  items: z.array(AuditEntrySchema),
  nextCursor: z.string().min(1).nullable(),
});

export type AuditLogResponse = z.infer<typeof AuditLogResponseSchema>;

export type AuditLogFilters = {
  actorId?: string | undefined;
  entity?: string | undefined;
  action?: string | undefined;
  from?: string | undefined;
  to?: string | undefined;
};
