import { z } from 'zod';
import {
  ADMIN_PAGE_MAX,
  ADMIN_PAGE_SIZE_DEFAULT,
  ADMIN_PAGE_SIZE_MAX,
  ADMIN_USER_QUERY_MAX,
  ADMIN_USER_QUERY_MIN,
} from '../../core/config/admin.js';

export const ADMIN_USER_ROLES = ['user', 'admin'] as const;
export const ADMIN_USER_STATUSES = ['active', 'blocked'] as const;

const emptyToUndefined = (value: unknown): unknown =>
  typeof value === 'string' && value.trim() === '' ? undefined : value;

export const adminUserIdParamsSchema = z.object({ id: z.uuid() });
export type AdminUserIdParams = z.infer<typeof adminUserIdParamsSchema>;

export const adminListUsersQuerySchema = z.object({
  q: z.preprocess(
    emptyToUndefined,
    z.string().trim().min(ADMIN_USER_QUERY_MIN).max(ADMIN_USER_QUERY_MAX).optional(),
  ),
  role: z.preprocess(emptyToUndefined, z.enum(ADMIN_USER_ROLES).optional()),
  status: z.preprocess(emptyToUndefined, z.enum(ADMIN_USER_STATUSES).optional()),
  page: z.coerce.number().int().min(1).max(ADMIN_PAGE_MAX).default(1),
  size: z.coerce.number().int().min(1).max(ADMIN_PAGE_SIZE_MAX).default(ADMIN_PAGE_SIZE_DEFAULT),
});
export type AdminListUsersQuery = z.infer<typeof adminListUsersQuerySchema>;

export const adminUserSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  email: z.string().nullable(),
  role: z.enum(ADMIN_USER_ROLES),
  isOwner: z.boolean(),
  coins: z.number().int().nonnegative(),
  proUntil: z.iso.datetime().nullable(),
  status: z.enum(ADMIN_USER_STATUSES),
  blockedAt: z.iso.datetime().nullable(),
  createdAt: z.iso.datetime(),
});
export type AdminUser = z.infer<typeof adminUserSchema>;

export const adminUserListSchema = z.object({
  items: z.array(adminUserSchema),
  total: z.number().int().nonnegative(),
  page: z.number().int().positive(),
  size: z.number().int().positive(),
});
export type AdminUserList = z.infer<typeof adminUserListSchema>;
