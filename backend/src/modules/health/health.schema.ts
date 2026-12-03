import { z } from 'zod';

export const liveResponseSchema = z.object({
  status: z.literal('ok'),
});

export const readyResponseSchema = z.object({
  status: z.enum(['ok', 'unavailable']),
  redis: z.boolean(),
  postgres: z.boolean(),
});

export type LiveResponse = z.infer<typeof liveResponseSchema>;
export type ReadyResponse = z.infer<typeof readyResponseSchema>;
