import { z } from 'zod';
import { boundedI18n, nonEmptyPatch } from '../../core/admin/content-schema.js';
import {
  LANDING_BLOCKS_MAX,
  LANDING_BLOCK_BODY_MAX,
  LANDING_BLOCK_HEADING_MAX,
  LANDING_FIELD_MAX,
} from '../../core/config/admin-content.js';
import { LANDING_SLUG_MAX, LANDING_SLUG_RE } from '../../core/config/constants.js';
import { LANDING_SLUGS } from '../../core/config/site.js';

export const landingSlugSchema = z.enum(LANDING_SLUGS);

export const landingBlockSchema = z
  .object({
    heading: boundedI18n(LANDING_BLOCK_HEADING_MAX),
    body: boundedI18n(LANDING_BLOCK_BODY_MAX),
  })
  .strict();
export type LandingBlock = z.infer<typeof landingBlockSchema>;

export const landingBlocksSchema = z.array(landingBlockSchema).min(1).max(LANDING_BLOCKS_MAX);

const field = boundedI18n(LANDING_FIELD_MAX);

export const landingPageSchema = z.object({
  slug: landingSlugSchema,
  title: field,
  description: field,
  keywords: field,
  pill: field,
  h1: field,
  lead: field,
  blocks: landingBlocksSchema,
  updatedAt: z.string(),
});
export type LandingPageDto = z.infer<typeof landingPageSchema>;

export const landingParamsSchema = z.object({ slug: z.string().min(1).max(100) }).strict();

export const publicLandingParamsSchema = z
  .object({ slug: z.string().min(1).max(LANDING_SLUG_MAX).regex(LANDING_SLUG_RE) })
  .strict();
export type PublicLandingParams = z.infer<typeof publicLandingParamsSchema>;

export const publicLandingResponseSchema = z.object({
  item: landingPageSchema,
});
export type PublicLandingResponse = z.infer<typeof publicLandingResponseSchema>;

export const publicLandingListResponseSchema = z.object({
  items: z.array(landingPageSchema),
});
export type PublicLandingListResponse = z.infer<typeof publicLandingListResponseSchema>;

export const updateLandingBodySchema = nonEmptyPatch(
  z
    .object({
      title: field,
      description: field,
      keywords: field,
      pill: field,
      h1: field,
      lead: field,
      blocks: landingBlocksSchema,
    })
    .partial()
    .strict(),
);
export type UpdateLandingInput = z.output<typeof updateLandingBodySchema>;
