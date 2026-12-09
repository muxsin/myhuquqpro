import { z } from 'zod';
import { I18nTextSchema } from '@/shared/lib';

export const QUESTION_BANKS = ['practice', 'cert_y1', 'cert_y2', 'cert_open', 'legal_en'] as const;
export const QUESTION_WRITABLE_BANKS = ['practice', 'cert_y1', 'cert_y2', 'cert_open'] as const;
export const QUESTION_TYPES = ['mcq', 'open'] as const;

export const QUESTION_ID_RE = /^[A-Za-z0-9_-]{1,64}$/;
export const QUESTION_OPTIONS_COUNT = 4;
export const QUESTION_TEXT_MAX = 5_000;
export const QUESTION_OPTION_MAX = 1_000;
export const QUESTION_EXPLANATION_MAX = 10_000;
export const QUESTION_SCENARIO_TEXT_MAX = 20_000;
export const QUESTION_SCENARIO_SET_ID_MAX = 64;
export const QUESTION_ACCEPTED_ANSWER_MAX = 300;
export const QUESTION_ACCEPTED_ANSWERS_MAX = 20;
export const QUESTION_DISPLAY_ANSWER_MAX = 1_000;
export const QUESTION_SEARCH_MIN = 2;
export const QUESTION_SEARCH_MAX = 120;
export const QUESTION_IMPORT_MAX_ITEMS = 2_000;
export const QUESTION_IMPORT_FILE_MAX_BYTES = 5 * 1024 * 1024;
export const ADMIN_QUESTIONS_PAGE_SIZE = 20;

export const QuestionBankSchema = z.enum(QUESTION_BANKS);
export type QuestionBank = z.infer<typeof QuestionBankSchema>;
export type WritableQuestionBank = (typeof QUESTION_WRITABLE_BANKS)[number];

export const QuestionTypeSchema = z.enum(QUESTION_TYPES);
export type QuestionType = z.infer<typeof QuestionTypeSchema>;

export const AdminQuestionSchema = z.object({
  id: z.string().min(1),
  topicId: z.string().nullable(),
  bank: QuestionBankSchema,
  type: QuestionTypeSchema,
  scenarioSetId: z.string().nullable(),
  scenarioText: I18nTextSchema.nullable(),
  text: I18nTextSchema,
  options: z.array(I18nTextSchema).nullable(),
  correctIndex: z.number().int().nullable(),
  acceptedAnswers: z.array(z.string()).nullable(),
  displayAnswer: I18nTextSchema.nullable(),
  explanation: I18nTextSchema.nullable(),
  isActive: z.boolean(),
  readOnly: z.boolean(),
  createdAt: z.string().min(1),
  updatedAt: z.string().min(1),
});
export type AdminQuestion = z.infer<typeof AdminQuestionSchema>;

export const AdminQuestionListResponseSchema = z.object({
  items: z.array(AdminQuestionSchema),
  total: z.number().int().nonnegative(),
  page: z.number().int().min(1),
  size: z.number().int().min(1),
});
export type AdminQuestionListResponse = z.infer<typeof AdminQuestionListResponseSchema>;

export const AdminQuestionResponseSchema = z.object({ question: AdminQuestionSchema });
export const AdminQuestionDeleteResponseSchema = z.object({ ok: z.literal(true) });

export const QuestionExportResponseSchema = z.object({
  items: z.array(z.record(z.string(), z.unknown())),
});

export const ImportErrorSchema = z.object({
  index: z.number().int().nonnegative(),
  path: z.string(),
  message: z.string(),
});
export type ImportError = z.infer<typeof ImportErrorSchema>;

export const ImportQuestionsResponseSchema = z.object({
  create: z.number().int().nonnegative(),
  update: z.number().int().nonnegative(),
  unchanged: z.number().int().nonnegative(),
  errors: z.array(ImportErrorSchema),
  applied: z.boolean(),
});
export type ImportQuestionsResponse = z.infer<typeof ImportQuestionsResponseSchema>;

type LocalizedInput = { uz: string; ru?: string; en?: string };

export type AdminQuestionInput = {
  topicId: string;
  bank: WritableQuestionBank;
  type: QuestionType;
  scenarioSetId: string | null;
  scenarioText: LocalizedInput | null;
  text: LocalizedInput;
  options: LocalizedInput[] | null;
  correctIndex: number | null;
  acceptedAnswers: string[] | null;
  displayAnswer: LocalizedInput | null;
  explanation: LocalizedInput | null;
  isActive: boolean;
};

export type AdminQuestionCreateInput = AdminQuestionInput & { id?: string };

export type AdminQuestionsQuery = {
  topic?: string | undefined;
  bank?: QuestionBank | undefined;
  type?: QuestionType | undefined;
  q?: string | undefined;
  active?: boolean | undefined;
  page?: number | undefined;
  size?: number | undefined;
};

export type ExportQuestionsQuery = {
  topic?: string | undefined;
  bank?: WritableQuestionBank | undefined;
};
