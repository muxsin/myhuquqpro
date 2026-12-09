import { z } from 'zod';
import { httpClient } from '@/shared/api';
import { CreatedProCodeSchema, type CreatedProCode } from '@/entities/pro-code';

export const PRO_CODE_DAYS_MAX = 3650;
export const PRO_CODE_USES_MAX = 10000;
export const PRO_CODE_NOTE_MAX = 500;

export const CreateProCodeInputSchema = z.object({
  durationDays: z.number().int().min(1).max(PRO_CODE_DAYS_MAX),
  maxUses: z.number().int().min(1).max(PRO_CODE_USES_MAX),
  expiresAt: z.string().nullable(),
  note: z.string().max(PRO_CODE_NOTE_MAX).nullable(),
});

export type CreateProCodeInput = z.infer<typeof CreateProCodeInputSchema>;

export function createAdminProCode(input: CreateProCodeInput): Promise<CreatedProCode> {
  return httpClient.post('/admin/pro-codes', input, { schema: CreatedProCodeSchema });
}
