import { ApiError, httpClient } from '@/shared/api';
import {
  ADMIN_QUESTIONS_PAGE_SIZE,
  AdminQuestionDeleteResponseSchema,
  AdminQuestionListResponseSchema,
  AdminQuestionResponseSchema,
  ImportQuestionsResponseSchema,
  QUESTION_SEARCH_MAX,
  QUESTION_SEARCH_MIN,
  QuestionExportResponseSchema,
  type AdminQuestion,
  type AdminQuestionCreateInput,
  type AdminQuestionInput,
  type AdminQuestionListResponse,
  type AdminQuestionsQuery,
  type ExportQuestionsQuery,
  type ImportQuestionsResponse,
} from '../model/schemas';

export function buildAdminQuestionsPath(query: AdminQuestionsQuery): string {
  const params = new URLSearchParams();
  const q = query.q?.trim();
  if (q && q.length >= QUESTION_SEARCH_MIN) params.set('q', q.slice(0, QUESTION_SEARCH_MAX));
  if (query.topic) params.set('topic', query.topic);
  if (query.bank) params.set('bank', query.bank);
  if (query.type) params.set('type', query.type);
  if (query.active !== undefined) params.set('active', String(query.active));
  params.set('page', String(query.page ?? 1));
  params.set('size', String(query.size ?? ADMIN_QUESTIONS_PAGE_SIZE));
  return `/admin/questions?${params.toString()}`;
}

export function getAdminQuestions(
  query: AdminQuestionsQuery,
  signal?: AbortSignal,
): Promise<AdminQuestionListResponse> {
  return httpClient.get(buildAdminQuestionsPath(query), {
    schema: AdminQuestionListResponseSchema,
    signal,
  });
}

export async function createAdminQuestion(input: AdminQuestionCreateInput): Promise<AdminQuestion> {
  const { question } = await httpClient.post('/admin/questions', input, {
    schema: AdminQuestionResponseSchema,
  });
  return question;
}

export async function updateAdminQuestion(
  id: string,
  input: AdminQuestionInput,
): Promise<AdminQuestion> {
  const { question } = await httpClient.patch(`/admin/questions/${encodeURIComponent(id)}`, input, {
    schema: AdminQuestionResponseSchema,
  });
  return question;
}

export async function deleteAdminQuestion(id: string): Promise<void> {
  await httpClient.delete(`/admin/questions/${encodeURIComponent(id)}`, {
    schema: AdminQuestionDeleteResponseSchema,
  });
}

export async function exportAdminQuestions(
  query: ExportQuestionsQuery,
): Promise<Record<string, unknown>[]> {
  const params = new URLSearchParams();
  if (query.topic) params.set('topic', query.topic);
  if (query.bank) params.set('bank', query.bank);
  const suffix = params.size > 0 ? `?${params.toString()}` : '';
  const { items } = await httpClient.get(`/admin/questions/export${suffix}`, {
    schema: QuestionExportResponseSchema,
  });
  return items;
}

export async function importAdminQuestions(
  items: readonly unknown[],
  dryRun: boolean,
): Promise<ImportQuestionsResponse> {
  try {
    return await httpClient.post(
      `/admin/questions/import?dryRun=${dryRun ? 'true' : 'false'}`,
      { items },
      { schema: ImportQuestionsResponseSchema },
    );
  } catch (error) {
    if (error instanceof ApiError && error.status === 422) {
      const parsed = ImportQuestionsResponseSchema.safeParse(error.details);
      if (parsed.success) return parsed.data;
    }
    throw error;
  }
}
