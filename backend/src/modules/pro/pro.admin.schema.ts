import { z } from 'zod';
import {
  ADMIN_PAGE_MAX,
  ADMIN_PAGE_SIZE_DEFAULT,
  ADMIN_PAGE_SIZE_MAX,
  ADMIN_PRO_CODE_NOTE_MAX,
  ADMIN_PRO_DAYS_MAX,
  ADMIN_PRO_DAYS_MIN,
} from '../../core/config/admin.js';
import {
  PRO_CODE_DEFAULT_DAYS,
  PRO_CODE_DEFAULT_MAX_USES,
  PRO_CODE_MAX_USES,
} from '../../core/config/constants.js';

export const PRO_CODE_STATES = ['active', 'used', 'expired', 'revoked'] as const;
export const ADMIN_PRO_ACTIONS = ['grant', 'revoke'] as const;

const emptyToUndefined = (value: unknown): unknown =>
  typeof value === 'string' && value.trim() === '' ? undefined : value;

export const adminIdParamsSchema = z.object({ id: z.uuid() });
export type AdminIdParams = z.infer<typeof adminIdParamsSchema>;

export const adminCreateProCodeBodySchema = z
  .object({
    durationDays: z
      .number()
      .int()
      .min(ADMIN_PRO_DAYS_MIN)
      .max(ADMIN_PRO_DAYS_MAX)
      .default(PRO_CODE_DEFAULT_DAYS),
    maxUses: z.number().int().min(1).max(PRO_CODE_MAX_USES).default(PRO_CODE_DEFAULT_MAX_USES),
    expiresAt: z.iso.datetime({ offset: true }).nullable().optional(),
    note: z.string().trim().max(ADMIN_PRO_CODE_NOTE_MAX).nullable().optional(),
  })
  .strict();
export type AdminCreateProCodeBody = z.infer<typeof adminCreateProCodeBodySchema>;

export const adminListProCodesQuerySchema = z.object({
  status: z.preprocess(emptyToUndefined, z.enum(PRO_CODE_STATES).optional()),
  page: z.coerce.number().int().min(1).max(ADMIN_PAGE_MAX).default(1),
  size: z.coerce.number().int().min(1).max(ADMIN_PAGE_SIZE_MAX).default(ADMIN_PAGE_SIZE_DEFAULT),
});
export type AdminListProCodesQuery = z.infer<typeof adminListProCodesQuerySchema>;

export const adminProCodeSchema = z.object({
  id: z.uuid(),
  codeHint: z.string(),
  durationDays: z.number().int().positive(),
  maxUses: z.number().int().positive(),
  usesCount: z.number().int().nonnegative(),
  expiresAt: z.iso.datetime().nullable(),
  note: z.string().nullable(),
  state: z.enum(PRO_CODE_STATES),
  createdAt: z.iso.datetime(),
  revokedAt: z.iso.datetime().nullable(),
});
export type AdminProCode = z.infer<typeof adminProCodeSchema>;

export const adminCreatedProCodeSchema = adminProCodeSchema.extend({ code: z.string() });
export type AdminCreatedProCode = z.infer<typeof adminCreatedProCodeSchema>;

export const adminProCodeListSchema = z.object({
  items: z.array(adminProCodeSchema),
  total: z.number().int().nonnegative(),
  page: z.number().int().positive(),
  size: z.number().int().positive(),
});
export type AdminProCodeList = z.infer<typeof adminProCodeListSchema>;

export const adminSetUserProBodySchema = z
  .object({
    action: z.enum(ADMIN_PRO_ACTIONS),
    days: z.number().int().min(ADMIN_PRO_DAYS_MIN).max(ADMIN_PRO_DAYS_MAX),
  })
  .strict();
export type AdminSetUserProBody = z.infer<typeof adminSetUserProBodySchema>;

export const adminSetUserProResponseSchema = z.object({
  userId: z.uuid(),
  proUntil: z.iso.datetime(),
  days: z.number().int(),
});
export type AdminSetUserProResponse = z.infer<typeof adminSetUserProResponseSchema>;
