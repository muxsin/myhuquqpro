import { z } from 'zod';

export const AdminUserRoleSchema = z.enum(['user', 'admin']);
export type AdminUserRole = z.infer<typeof AdminUserRoleSchema>;

export const AdminUserStatusSchema = z.enum(['active', 'blocked']);
export type AdminUserStatus = z.infer<typeof AdminUserStatusSchema>;

export const AdminUserSchema = z.object({
  id: z.string().min(1),
  name: z.string(),
  email: z.string().nullable(),
  role: AdminUserRoleSchema,
  isOwner: z.boolean(),
  coins: z.number().int().nonnegative(),
  proUntil: z.string().nullable(),
  status: AdminUserStatusSchema,
  blockedAt: z.string().nullable(),
  createdAt: z.string().min(1),
});

export type AdminUser = z.infer<typeof AdminUserSchema>;

export const AdminUserListResponseSchema = z.object({
  items: z.array(AdminUserSchema),
  total: z.number().int().nonnegative(),
  page: z.number().int().min(1),
  size: z.number().int().min(1),
});

export type AdminUserListResponse = z.infer<typeof AdminUserListResponseSchema>;

export type AdminUsersQuery = {
  q?: string | undefined;
  role?: AdminUserRole | undefined;
  status?: AdminUserStatus | undefined;
  page?: number | undefined;
  size?: number | undefined;
};
