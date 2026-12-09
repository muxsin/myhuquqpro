import { z } from 'zod';
import { httpClient } from '@/shared/api';
import { I18nTextSchema } from '@/shared/lib';

export const TICKER_MAX_LINES = 10;
export const TICKER_TEXT_MAX = 200;
export const TICKER_URL_MAX = 2000;

export const TickerLineSchema = z.object({
  text: I18nTextSchema,
  url: z.string().nullable().optional(),
});

export const TickerSchema = z.object({ lines: z.array(TickerLineSchema) });

export type TickerLine = z.infer<typeof TickerLineSchema>;
export type Ticker = z.infer<typeof TickerSchema>;

export type TickerLineInput = {
  text: { uz: string; ru?: string; en?: string };
  url: string | null;
};

const TICKER_ENDPOINT = '/admin/ticker';

export function getTicker(signal?: AbortSignal): Promise<Ticker> {
  return httpClient.get(TICKER_ENDPOINT, { schema: TickerSchema, signal });
}

export function putTicker(lines: readonly TickerLineInput[]): Promise<Ticker> {
  return httpClient.put(TICKER_ENDPOINT, { lines }, { schema: TickerSchema });
}

export function resetTicker(): Promise<Ticker> {
  return httpClient.post(`${TICKER_ENDPOINT}/reset`, undefined, { schema: TickerSchema });
}
