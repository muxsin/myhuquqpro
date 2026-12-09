import { z } from 'zod';
import { I18nTextSchema } from '@/shared/lib';

export const TickerLineSchema = z.object({
  text: I18nTextSchema,
  url: z
    .string()
    .nullable()
    .optional()
    .transform((value) => value ?? null),
});

export type TickerLine = z.infer<typeof TickerLineSchema>;

export const TickerResponseSchema = z.object({
  lines: z.array(TickerLineSchema),
});

export type TickerResponse = z.infer<typeof TickerResponseSchema>;

export function getSafeHttpUrl(raw: string | null | undefined): string | null {
  if (!raw) {
    return null;
  }
  const trimmed = raw.trim();
  if (!trimmed) {
    return null;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.href;
    }
    return null;
  } catch {
    return null;
  }
}
