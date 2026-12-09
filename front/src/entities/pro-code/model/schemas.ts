import { z } from 'zod';

export const ProCodeStateSchema = z.enum(['active', 'used', 'expired', 'revoked']);
export type ProCodeState = z.infer<typeof ProCodeStateSchema>;

export const AdminProCodeSchema = z.object({
  id: z.string().min(1),
  codeHint: z.string(),
  durationDays: z.number().int().positive(),
  maxUses: z.number().int().positive(),
  usesCount: z.number().int().nonnegative(),
  expiresAt: z.string().nullable(),
  note: z.string().nullable(),
  state: ProCodeStateSchema,
  createdAt: z.string().min(1),
  revokedAt: z.string().nullable(),
});

export type AdminProCode = z.infer<typeof AdminProCodeSchema>;

export const CreatedProCodeSchema = AdminProCodeSchema.extend({
  code: z.string().min(1),
});

export type CreatedProCode = z.infer<typeof CreatedProCodeSchema>;

export const AdminProCodeListResponseSchema = z.object({
  items: z.array(AdminProCodeSchema),
  total: z.number().int().nonnegative(),
  page: z.number().int().min(1),
  size: z.number().int().min(1),
});

export type AdminProCodeListResponse = z.infer<typeof AdminProCodeListResponseSchema>;

export type AdminProCodesQuery = {
  status?: ProCodeState | undefined;
  page?: number | undefined;
  size?: number | undefined;
};
