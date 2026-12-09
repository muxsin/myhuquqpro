import { z } from 'zod';
import { I18nTextSchema } from '@/shared/lib';
import type { ContentField } from './types';

export const LANDING_BLOCKS_MAX = 30;
export const LANDING_FIELD_MAX = 1000;
export const LANDING_BLOCK_HEADING_MAX = 300;
export const LANDING_BLOCK_BODY_MAX = 5000;

export const LANDING_FIELDS: readonly ContentField[] = [
  { name: 'title', kind: 'i18n', maxLength: LANDING_FIELD_MAX },
  { name: 'description', kind: 'i18nArea', maxLength: LANDING_FIELD_MAX },
  { name: 'keywords', kind: 'i18n', maxLength: LANDING_FIELD_MAX },
  { name: 'pill', kind: 'i18n', maxLength: LANDING_FIELD_MAX },
  { name: 'h1', kind: 'i18n', maxLength: LANDING_FIELD_MAX },
  { name: 'lead', kind: 'i18nArea', maxLength: LANDING_FIELD_MAX },
];

export const LANDING_BLOCK_FIELDS: readonly ContentField[] = [
  { name: 'heading', kind: 'i18n', maxLength: LANDING_BLOCK_HEADING_MAX },
  { name: 'body', kind: 'i18nArea', maxLength: LANDING_BLOCK_BODY_MAX },
];

export const LandingBlockSchema = z.object({
  heading: I18nTextSchema,
  body: I18nTextSchema,
});

export const LandingPageSchema = z.object({
  slug: z.string().min(1),
  title: I18nTextSchema,
  description: I18nTextSchema,
  keywords: I18nTextSchema,
  pill: I18nTextSchema,
  h1: I18nTextSchema,
  lead: I18nTextSchema,
  blocks: z.array(LandingBlockSchema).min(1),
  updatedAt: z.string(),
});

export type LandingPage = z.infer<typeof LandingPageSchema>;
