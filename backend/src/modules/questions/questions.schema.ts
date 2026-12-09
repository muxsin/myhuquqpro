import { z } from 'zod';
import {
  QUESTION_ACCEPTED_ANSWERS_MAX,
  QUESTION_ACCEPTED_ANSWER_MAX,
  QUESTION_ADMIN_PAGE_SIZE_DEFAULT,
  QUESTION_ADMIN_PAGE_SIZE_MAX,
  QUESTION_BANKS,
  QUESTION_DISPLAY_ANSWER_MAX,
  QUESTION_EXPLANATION_MAX,
  QUESTION_ID_RE,
  QUESTION_IMPORT_MAX_ITEMS,
  QUESTION_OPTION_MAX,
  QUESTION_RESERVED_ID_PREFIX,
  QUESTION_SCENARIO_SET_ID_MAX,
  QUESTION_SCENARIO_TEXT_MAX,
  QUESTION_SEARCH_MAX,
  QUESTION_SEARCH_MIN,
  QUESTION_TEXT_MAX,
  QUESTION_TOPIC_ID_RE,
  QUESTION_TYPES,
  QUESTION_WRITABLE_BANKS,
} from '../../core/config/questions.js';
import { I18N_OPTIONS_COUNT } from '../../core/db/types.js';

const trimmed = (max: number) => z.string().trim().min(1).max(max);

const i18n = (max: number) =>
  z.strictObject({
    uz: trimmed(max),
    ru: trimmed(max).optional(),
    en: trimmed(max).optional(),
  });

const idSchema = z
  .string()
  .regex(QUESTION_ID_RE)
  .refine((value) => !value.startsWith(QUESTION_RESERVED_ID_PREFIX), {
    error: 'Id prefix is reserved',
  });
const topicIdSchema = z.string().regex(QUESTION_TOPIC_ID_RE);
const scenarioSetIdSchema = z.string().trim().min(1).max(QUESTION_SCENARIO_SET_ID_MAX);

const textSchema = i18n(QUESTION_TEXT_MAX);
const optionsSchema = z.array(i18n(QUESTION_OPTION_MAX)).length(I18N_OPTIONS_COUNT);
const correctIndexSchema = z
  .number()
  .int()
  .min(0)
  .max(I18N_OPTIONS_COUNT - 1);
const acceptedAnswersSchema = z
  .array(trimmed(QUESTION_ACCEPTED_ANSWER_MAX))
  .min(1)
  .max(QUESTION_ACCEPTED_ANSWERS_MAX);
const displayAnswerSchema = i18n(QUESTION_DISPLAY_ANSWER_MAX);
const explanationSchema = i18n(QUESTION_EXPLANATION_MAX);
const scenarioTextSchema = i18n(QUESTION_SCENARIO_TEXT_MAX);

const commonShape = {
  topicId: topicIdSchema,
  bank: z.enum(QUESTION_WRITABLE_BANKS),
  scenarioSetId: scenarioSetIdSchema.nullable().default(null),
  scenarioText: scenarioTextSchema.nullable().default(null),
  text: textSchema,
  explanation: explanationSchema.nullable().default(null),
  isActive: z.boolean().default(true),
};

const mcqShape = {
  ...commonShape,
  type: z.literal('mcq'),
  options: optionsSchema,
  correctIndex: correctIndexSchema,
  acceptedAnswers: z.null().default(null),
  displayAnswer: z.null().default(null),
};

const openShape = {
  ...commonShape,
  type: z.literal('open'),
  options: z.null().default(null),
  correctIndex: z.null().default(null),
  acceptedAnswers: acceptedAnswersSchema,
  displayAnswer: displayAnswerSchema.nullable().default(null),
};

type ScenarioFields = { bank: string; scenarioSetId: string | null; scenarioText: unknown };

function requireScenario(value: ScenarioFields, ctx: z.RefinementCtx): void {
  if (value.bank !== 'cert_y2') return;
  if (value.scenarioSetId === null) {
    ctx.addIssue({
      code: 'custom',
      message: 'cert_y2 question requires scenarioSetId',
      path: ['scenarioSetId'],
    });
  }
  if (value.scenarioText === null) {
    ctx.addIssue({
      code: 'custom',
      message: 'cert_y2 question requires scenarioText',
      path: ['scenarioText'],
    });
  }
}

export const questionItemSchema = z
  .discriminatedUnion('type', [
    z.strictObject({ id: idSchema, ...mcqShape }),
    z.strictObject({ id: idSchema, ...openShape }),
  ])
  .superRefine(requireScenario);
export type QuestionItem = z.output<typeof questionItemSchema>;

export const createQuestionBodySchema = z
  .discriminatedUnion('type', [
    z.strictObject({ id: idSchema.optional(), ...mcqShape }),
    z.strictObject({ id: idSchema.optional(), ...openShape }),
  ])
  .superRefine(requireScenario);
export type CreateQuestionBody = z.output<typeof createQuestionBodySchema>;

export const updateQuestionBodySchema = z
  .strictObject({
    topicId: topicIdSchema,
    bank: z.enum(QUESTION_WRITABLE_BANKS),
    type: z.enum(QUESTION_TYPES),
    scenarioSetId: scenarioSetIdSchema.nullable(),
    scenarioText: scenarioTextSchema.nullable(),
    text: textSchema,
    options: optionsSchema.nullable(),
    correctIndex: correctIndexSchema.nullable(),
    acceptedAnswers: acceptedAnswersSchema.nullable(),
    displayAnswer: displayAnswerSchema.nullable(),
    explanation: explanationSchema.nullable(),
    isActive: z.boolean(),
  })
  .partial()
  .refine((value) => Object.keys(value).length > 0, { error: 'At least one field is required' });
export type UpdateQuestionBody = z.output<typeof updateQuestionBodySchema>;

export const questionIdParamsSchema = z.strictObject({ id: z.string().regex(QUESTION_ID_RE) });
export type QuestionIdParams = z.infer<typeof questionIdParamsSchema>;

const emptyToUndefined = (value: unknown): unknown =>
  typeof value === 'string' && value.trim() === '' ? undefined : value;

export const adminListQuestionsQuerySchema = z.strictObject({
  topic: z.preprocess(emptyToUndefined, topicIdSchema.optional()),
  bank: z.preprocess(emptyToUndefined, z.enum(QUESTION_BANKS).optional()),
  type: z.preprocess(emptyToUndefined, z.enum(QUESTION_TYPES).optional()),
  q: z.preprocess(
    emptyToUndefined,
    z.string().trim().min(QUESTION_SEARCH_MIN).max(QUESTION_SEARCH_MAX).optional(),
  ),
  active: z.preprocess(
    emptyToUndefined,
    z
      .enum(['true', 'false'])
      .transform((value) => value === 'true')
      .optional(),
  ),
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  size: z.coerce
    .number()
    .int()
    .min(1)
    .max(QUESTION_ADMIN_PAGE_SIZE_MAX)
    .default(QUESTION_ADMIN_PAGE_SIZE_DEFAULT),
});
export type AdminListQuestionsQuery = z.output<typeof adminListQuestionsQuerySchema>;

export const exportQuestionsQuerySchema = z.strictObject({
  topic: z.preprocess(emptyToUndefined, topicIdSchema.optional()),
  bank: z.preprocess(emptyToUndefined, z.enum(QUESTION_WRITABLE_BANKS).optional()),
});
export type ExportQuestionsQuery = z.output<typeof exportQuestionsQuerySchema>;

export const importQuestionsQuerySchema = z.strictObject({
  dryRun: z.preprocess(
    emptyToUndefined,
    z
      .enum(['true', 'false', '1', '0'])
      .transform((value) => value === 'true' || value === '1')
      .default(false),
  ),
});
export type ImportQuestionsQuery = z.output<typeof importQuestionsQuerySchema>;

export const importQuestionsBodySchema = z.strictObject({
  items: z.array(z.unknown()).max(QUESTION_IMPORT_MAX_ITEMS),
});
export type ImportQuestionsBody = z.output<typeof importQuestionsBodySchema>;

const isoSchema = z.iso.datetime();

export const adminQuestionSchema = z.object({
  id: z.string(),
  topicId: z.string().nullable(),
  bank: z.enum(QUESTION_BANKS),
  type: z.enum(QUESTION_TYPES),
  scenarioSetId: z.string().nullable(),
  scenarioText: scenarioTextSchema.nullable(),
  text: textSchema,
  options: optionsSchema.nullable(),
  correctIndex: z.number().int().nullable(),
  acceptedAnswers: z.array(z.string()).nullable(),
  displayAnswer: displayAnswerSchema.nullable(),
  explanation: explanationSchema.nullable(),
  isActive: z.boolean(),
  readOnly: z.boolean(),
  createdAt: isoSchema,
  updatedAt: isoSchema,
});
export type AdminQuestionDto = z.infer<typeof adminQuestionSchema>;

export const adminQuestionResponseSchema = z.object({ question: adminQuestionSchema });
export type AdminQuestionResponse = z.infer<typeof adminQuestionResponseSchema>;

export const adminQuestionListResponseSchema = z.object({
  items: z.array(adminQuestionSchema),
  total: z.number().int().nonnegative(),
  page: z.number().int().min(1),
  size: z.number().int().min(1).max(QUESTION_ADMIN_PAGE_SIZE_MAX),
});
export type AdminQuestionListResponse = z.infer<typeof adminQuestionListResponseSchema>;

export const adminDeleteQuestionResponseSchema = z.object({ ok: z.literal(true) });
export type AdminDeleteQuestionResponse = z.infer<typeof adminDeleteQuestionResponseSchema>;

export const questionExportResponseSchema = z.object({ items: z.array(questionItemSchema) });
export type QuestionExportResponse = z.output<typeof questionExportResponseSchema>;

export const importErrorSchema = z.object({
  index: z.number().int().nonnegative(),
  path: z.string(),
  message: z.string(),
});
export type ImportError = z.infer<typeof importErrorSchema>;

export const importQuestionsResponseSchema = z.object({
  create: z.number().int().nonnegative(),
  update: z.number().int().nonnegative(),
  unchanged: z.number().int().nonnegative(),
  errors: z.array(importErrorSchema),
  applied: z.boolean(),
});
export type ImportQuestionsResponse = z.infer<typeof importQuestionsResponseSchema>;
