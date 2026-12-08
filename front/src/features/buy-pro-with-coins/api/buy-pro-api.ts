import { z } from 'zod';
import { httpClient } from '@/shared/api';

export const BuyProWithCoinsInputSchema = z.object({
  requestId: z.string().uuid(),
});

export type BuyProWithCoinsInput = z.infer<typeof BuyProWithCoinsInputSchema>;

export const BuyProWithCoinsResponseSchema = z.object({
  proUntil: z.string().nullable(),
  coins: z.number().int().nonnegative(),
  days: z.number().int().positive(),
});

export type BuyProWithCoinsResponse = z.infer<typeof BuyProWithCoinsResponseSchema>;

export function buyProWithCoins(input: BuyProWithCoinsInput): Promise<BuyProWithCoinsResponse> {
  return httpClient.post('/pro/buy-with-coins', input, {
    schema: BuyProWithCoinsResponseSchema,
  });
}
