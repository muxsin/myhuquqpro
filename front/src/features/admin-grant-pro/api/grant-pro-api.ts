import { z } from 'zod';
import { httpClient } from '@/shared/api';

export const PRO_DAYS_MIN = 1;
export const PRO_DAYS_MAX = 3650;

export const ProActionSchema = z.enum(['grant', 'revoke']);
export type ProAction = z.infer<typeof ProActionSchema>;

export const GrantProInputSchema = z.object({
  action: ProActionSchema,
  days: z.number().int().min(PRO_DAYS_MIN).max(PRO_DAYS_MAX),
});
export type GrantProInput = z.infer<typeof GrantProInputSchema>;

export const GrantProResponseSchema = z.object({
  userId: z.string().min(1),
  proUntil: z.string().nullable(),
  days: z.number().int(),
});
export type GrantProResponse = z.infer<typeof GrantProResponseSchema>;

export function grantAdminPro(userId: string, input: GrantProInput): Promise<GrantProResponse> {
  return httpClient.post(`/admin/users/${encodeURIComponent(userId)}/pro`, input, {
    schema: GrantProResponseSchema,
  });
}
