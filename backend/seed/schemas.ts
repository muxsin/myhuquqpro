import { z } from 'zod';
import { ARTICLE_CATEGORY_KEYS, ARTICLE_SLUG_MAX } from '../src/core/config/articles.js';
import { I18N_OPTIONS_COUNT } from '../src/core/db/types.js';

const FORBIDDEN_HTML_RE = /<[a-zA-Z!/]|<script/i;

export const safeStringSchema = z
  .string()
  .trim()
  .min(1)
  .refine((val) => !FORBIDDEN_HTML_RE.test(val), {
    error: 'Seed text must not contain HTML tags or script',
  });

export const seedI18nTextSchema = z.object({
  uz: safeStringSchema,
  ru: safeStringSchema.optional(),
  en: safeStringSchema.optional(),
});

export const seedI18nOptionsSchema = z.array(seedI18nTextSchema).length(I18N_OPTIONS_COUNT);

const slugSchema = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
const topicIdSchema = z.string().regex(/^[a-z0-9_]+$/);
const lucideIconSchema = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
const httpUrlSchema = z
  .url()
  .refine((val) => val.startsWith('https://') || val.startsWith('http://'), {
    error: 'URL must use http or https',
  });

export const topicSeedSchema = z.object({
  id: topicIdSchema,
  sort: z.number().int().positive(),
  icon: lucideIconSchema,
  name: seedI18nTextSchema,
  description: seedI18nTextSchema,
});
export const topicsSeedFileSchema = z.array(topicSeedSchema).length(12);

export const scenarioSetSeedSchema = z.object({
  id: z.string().regex(/^c_y2_\d+$/),
  topicId: topicIdSchema,
});
export const scenarioSetsSeedFileSchema = z.array(scenarioSetSeedSchema).length(4);

export const questionSeedSchema = z
  .object({
    id: safeStringSchema,
    topicId: topicIdSchema,
    type: z.enum(['mcq', 'open']),
    bank: z.enum(['practice', 'cert_y1', 'cert_y2', 'cert_open']),
    scenarioSetId: z.string().min(1).nullable(),
    scenarioText: seedI18nTextSchema.nullable(),
    text: seedI18nTextSchema,
    options: seedI18nOptionsSchema.nullable(),
    correctIndex: z.number().int().min(0).max(3).nullable(),
    acceptedAnswers: z.array(safeStringSchema).min(1).nullable(),
    displayAnswer: seedI18nTextSchema.nullable(),
    explanation: seedI18nTextSchema.nullable(),
    isActive: z.boolean(),
  })
  .superRefine((q, ctx) => {
    if (q.type === 'mcq') {
      if (q.options === null) {
        ctx.addIssue({
          code: 'custom',
          message: 'MCQ question requires 4 options',
          path: ['options'],
        });
      }
      if (q.correctIndex === null) {
        ctx.addIssue({
          code: 'custom',
          message: 'MCQ question requires correctIndex',
          path: ['correctIndex'],
        });
      }
      if (q.acceptedAnswers !== null) {
        ctx.addIssue({
          code: 'custom',
          message: 'MCQ question must not have acceptedAnswers',
          path: ['acceptedAnswers'],
        });
      }
      if (q.displayAnswer !== null) {
        ctx.addIssue({
          code: 'custom',
          message: 'MCQ question must not have displayAnswer',
          path: ['displayAnswer'],
        });
      }
    } else {
      if (q.options !== null) {
        ctx.addIssue({
          code: 'custom',
          message: 'Open question must not have options',
          path: ['options'],
        });
      }
      if (q.correctIndex !== null) {
        ctx.addIssue({
          code: 'custom',
          message: 'Open question must not have correctIndex',
          path: ['correctIndex'],
        });
      }
      if (q.acceptedAnswers === null) {
        ctx.addIssue({
          code: 'custom',
          message: 'Open question requires acceptedAnswers',
          path: ['acceptedAnswers'],
        });
      }
    }

    if (q.bank === 'cert_y2') {
      if (q.scenarioSetId === null) {
        ctx.addIssue({
          code: 'custom',
          message: 'cert_y2 question requires scenarioSetId',
          path: ['scenarioSetId'],
        });
      }
      if (q.scenarioText === null) {
        ctx.addIssue({
          code: 'custom',
          message: 'cert_y2 question requires scenarioText',
          path: ['scenarioText'],
        });
      }
    }
  });
export const questionsSeedFileSchema = z.array(questionSeedSchema).length(876);

export const lectureSeedSchema = z.object({
  topicId: topicIdSchema,
  position: z.number().int().positive(),
  heading: seedI18nTextSchema,
  body: seedI18nTextSchema,
});
export const lecturesSeedFileSchema = z.array(lectureSeedSchema).length(72);

export const articleSeedSchema = z.object({
  legacyId: safeStringSchema,
  slug: slugSchema.max(ARTICLE_SLUG_MAX),
  category: z.enum(ARTICLE_CATEGORY_KEYS),
  relatedTopicId: topicIdSchema,
  title: seedI18nTextSchema,
  summary: seedI18nTextSchema,
  body: seedI18nTextSchema,
  authorName: safeStringSchema,
  status: z.enum(['draft', 'published']),
  publishedAt: z.iso.datetime(),
  readingMinutes: z.number().int().positive(),
});
export const articlesSeedFileSchema = z.array(articleSeedSchema).length(3);

export const cheatsheetItemSeedSchema = z.object({
  position: z.number().int().positive(),
  topic: seedI18nTextSchema,
  metric: seedI18nTextSchema,
  rule: seedI18nTextSchema,
});
export const cheatsheetItemsSeedFileSchema = z.array(cheatsheetItemSeedSchema).length(12);

export const lawSeedSchema = z.object({
  position: z.number().int().positive(),
  number: safeStringSchema,
  title: seedI18nTextSchema,
  url: httpUrlSchema,
});
export const lawsSeedFileSchema = z.array(lawSeedSchema).length(40);

export const legalTermSeedSchema = z.object({
  id: slugSchema,
  en: safeStringSchema,
  translation: seedI18nTextSchema,
  category: safeStringSchema,
  example: safeStringSchema.nullable(),
  position: z.number().int().positive(),
});
export const legalTermsSeedFileSchema = z.array(legalTermSeedSchema).length(50);

export const collocationSeedSchema = z.object({
  position: z.number().int().positive(),
  phrase: safeStringSchema,
  meaning: seedI18nTextSchema,
});
export const collocationsSeedFileSchema = z.array(collocationSeedSchema).length(6);

export const consultingCaseSeedSchema = z.object({
  position: z.number().int().positive(),
  badge: seedI18nTextSchema,
  title: seedI18nTextSchema,
  solution: seedI18nTextSchema,
});
export const consultingCasesSeedFileSchema = z.array(consultingCaseSeedSchema).length(4);

export const shopItemSeedSchema = z.object({
  id: z.string().regex(/^sp\d+$/),
  category: safeStringSchema,
  title: seedI18nTextSchema,
  description: seedI18nTextSchema,
  priceUzs: z.number().int().positive(),
  position: z.number().int().positive(),
  isActive: z.boolean(),
});
export const shopItemsSeedFileSchema = z.array(shopItemSeedSchema).length(15);

export const tickerLineSeedSchema = z.object({
  text: seedI18nTextSchema,
  url: httpUrlSchema.nullable(),
});
export const tickerSeedFileSchema = z.array(tickerLineSeedSchema).length(4);

export const landingBlockSeedSchema = z.object({
  heading: seedI18nTextSchema,
  body: seedI18nTextSchema,
});

export const landingPageSeedSchema = z.object({
  slug: slugSchema,
  title: seedI18nTextSchema,
  description: seedI18nTextSchema,
  keywords: seedI18nTextSchema,
  pill: seedI18nTextSchema,
  h1: seedI18nTextSchema,
  lead: seedI18nTextSchema,
  blocks: z.array(landingBlockSeedSchema).min(1),
});
export const landingPagesSeedFileSchema = z.array(landingPageSeedSchema).length(6);

export type TopicSeed = z.infer<typeof topicSeedSchema>;
export type ScenarioSetSeed = z.infer<typeof scenarioSetSeedSchema>;
export type QuestionSeed = z.infer<typeof questionSeedSchema>;
export type LectureSeed = z.infer<typeof lectureSeedSchema>;
export type ArticleSeed = z.infer<typeof articleSeedSchema>;
export type CheatsheetItemSeed = z.infer<typeof cheatsheetItemSeedSchema>;
export type LawSeed = z.infer<typeof lawSeedSchema>;
export type LegalTermSeed = z.infer<typeof legalTermSeedSchema>;
export type CollocationSeed = z.infer<typeof collocationSeedSchema>;
export type ConsultingCaseSeed = z.infer<typeof consultingCaseSeedSchema>;
export type ShopItemSeed = z.infer<typeof shopItemSeedSchema>;
export type TickerLineSeed = z.infer<typeof tickerLineSeedSchema>;
export type LandingPageSeed = z.infer<typeof landingPageSeedSchema>;
