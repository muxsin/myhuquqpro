import { z } from 'zod';
import { LANDING_SLUGS } from '@/shared/config';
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

export const LandingSlugSchema = z.enum(LANDING_SLUGS);

export const LandingBlockSchema = z.object({
  heading: I18nTextSchema,
  body: I18nTextSchema,
});

export type LandingBlock = z.infer<typeof LandingBlockSchema>;

export const LandingPageSchema = z.object({
  slug: LandingSlugSchema,
  title: I18nTextSchema,
  description: I18nTextSchema,
  keywords: I18nTextSchema,
  pill: I18nTextSchema,
  h1: I18nTextSchema,
  lead: I18nTextSchema,
  blocks: z.array(LandingBlockSchema),
  updatedAt: z.string(),
});

export type LandingPage = z.infer<typeof LandingPageSchema>;

export const LandingPageResponseSchema = z.object({
  item: LandingPageSchema,
});

export type LandingPageResponse = z.infer<typeof LandingPageResponseSchema>;

export const LandingListResponseSchema = z.object({
  items: z.array(LandingPageSchema),
});

export type LandingListResponse = z.infer<typeof LandingListResponseSchema>;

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
