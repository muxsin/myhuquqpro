import { z } from 'zod';
import { boundedI18n, httpsUrlSchema } from '../../core/admin/content-schema.js';
import { TICKER_MAX_LINES, TICKER_TEXT_MAX } from '../../core/config/admin-content.js';
import { i18nTextSchema } from '../../core/db/types.js';

export const tickerLineSchema = z
  .object({
    text: boundedI18n(TICKER_TEXT_MAX),
    url: httpsUrlSchema.nullish().transform((value) => value ?? null),
  })
  .strict();

export const updateTickerBodySchema = z
  .object({ lines: z.array(tickerLineSchema).min(1).max(TICKER_MAX_LINES) })
  .strict();
export type UpdateTickerInput = z.output<typeof updateTickerBodySchema>;

export const storedTickerSchema = z.object({
  lines: z.array(z.object({ text: i18nTextSchema, url: z.string().nullable().optional() })),
});

export const tickerQuerySchema = z.object({});

export const publicTickerLineSchema = z.object({
  text: i18nTextSchema,
  url: z.string().nullable(),
});

export const publicTickerResponseSchema = z.object({
  lines: z.array(publicTickerLineSchema),
});
export type PublicTickerResponse = z.infer<typeof publicTickerResponseSchema>;

export type TickerLineDto = { text: z.infer<typeof i18nTextSchema>; url: string | null };
export type TickerDto = { lines: TickerLineDto[] };
