import { z } from 'zod';
import { httpClient } from '@/shared/api';

export const RedeemProInputSchema = z.object({
  code: z.string().trim().min(1).max(64),
});

export type RedeemProInput = z.infer<typeof RedeemProInputSchema>;

export const RedeemProResponseSchema = z.object({
  proUntil: z.string(),
  days: z.number().int().positive(),
});

export type RedeemProResponse = z.infer<typeof RedeemProResponseSchema>;

export function redeemProCode(input: RedeemProInput): Promise<RedeemProResponse> {
  return httpClient.post('/pro/redeem', input, {
    schema: RedeemProResponseSchema,
  });
}
