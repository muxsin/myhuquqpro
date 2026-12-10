import { ApiError, httpClient, serverFetch } from '@/shared/api';
import { LEADERBOARD_CACHE_TAG, LEADERBOARD_REVALIDATE_SECONDS } from '@/shared/config';
import type { AppLocale } from '@/shared/i18n';
import type {
  ActiveAttemptResponse,
  AttemptView,
  CreateAttemptBody,
  LeaderboardResponse,
  NotebookClearResponse,
  NotebookRemoveWrongResponse,
  NotebookResponse,
  NotebookSavedResponse,
  NotebookTab,
  ResultsResponse,
  SubmitAnswerBody,
  SubmitAnswerResponse,
  ToggleFlagBody,
  ToggleFlagResponse,
} from '../model/schemas';

export type SignalOption = {
  signal?: AbortSignal | undefined;
};

export type GetResultsOptions = {
  cursor?: string | undefined;
  signal?: AbortSignal | undefined;
};

export async function createAttempt(input: CreateAttemptBody): Promise<AttemptView> {
  const { AttemptViewSchema } = await import('../model/schemas');
  return httpClient.post('/attempts', input, {
    schema: AttemptViewSchema,
  });
}

export async function getActiveAttempt(options?: SignalOption): Promise<ActiveAttemptResponse> {
  const raw = await httpClient.get<unknown>('/attempts/active', {
    signal: options?.signal,
  });
  if (typeof raw === 'object' && raw !== null && 'attempt' in raw && raw.attempt === null) {
    return { attempt: null };
  }
  const { ActiveAttemptResponseSchema } = await import('../model/schemas');
  const parsed = ActiveAttemptResponseSchema.safeParse(raw);
  if (!parsed.success) {
    throw new ApiError({
      status: 502,
      code: 'INVALID_RESPONSE',
      message: 'Response validation failed',
      details: parsed.error.flatten(),
    });
  }
  return parsed.data;
}

export async function getAttempt(id: string, options?: SignalOption): Promise<AttemptView> {
  const { AttemptViewSchema } = await import('../model/schemas');
  return httpClient.get(`/attempts/${encodeURIComponent(id)}`, {
    schema: AttemptViewSchema,
    signal: options?.signal,
  });
}

export async function submitAttemptAnswer(
  id: string,
  input: SubmitAnswerBody,
): Promise<SubmitAnswerResponse> {
  const { SubmitAnswerResponseSchema } = await import('../model/schemas');
  return httpClient.post(`/attempts/${encodeURIComponent(id)}/answers`, input, {
    schema: SubmitAnswerResponseSchema,
  });
}

export async function toggleAttemptFlag(
  id: string,
  input: ToggleFlagBody,
): Promise<ToggleFlagResponse> {
  const { ToggleFlagResponseSchema } = await import('../model/schemas');
  return httpClient.post(`/attempts/${encodeURIComponent(id)}/flag`, input, {
    schema: ToggleFlagResponseSchema,
  });
}

export async function finishAttempt(id: string): Promise<AttemptView> {
  const { AttemptViewSchema } = await import('../model/schemas');
  return httpClient.post(`/attempts/${encodeURIComponent(id)}/finish`, undefined, {
    schema: AttemptViewSchema,
  });
}

export async function getNotebook(
  tab: NotebookTab = 'wrong',
  options?: SignalOption,
): Promise<NotebookResponse> {
  const { NotebookResponseSchema } = await import('../model/schemas');
  return httpClient.get(`/me/notebook?tab=${encodeURIComponent(tab)}`, {
    schema: NotebookResponseSchema,
    signal: options?.signal,
  });
}

export async function saveNotebookQuestion(questionId: string): Promise<NotebookSavedResponse> {
  const { NotebookSavedResponseSchema } = await import('../model/schemas');
  return httpClient.put(`/me/notebook/saved/${encodeURIComponent(questionId)}`, undefined, {
    schema: NotebookSavedResponseSchema,
  });
}

export async function unsaveNotebookQuestion(questionId: string): Promise<NotebookSavedResponse> {
  const { NotebookSavedResponseSchema } = await import('../model/schemas');
  return httpClient.delete(`/me/notebook/saved/${encodeURIComponent(questionId)}`, {
    schema: NotebookSavedResponseSchema,
  });
}

export async function removeWrongNotebookQuestion(
  questionId: string,
): Promise<NotebookRemoveWrongResponse> {
  const { NotebookRemoveWrongResponseSchema } = await import('../model/schemas');
  return httpClient.delete(`/me/notebook/wrong/${encodeURIComponent(questionId)}`, {
    schema: NotebookRemoveWrongResponseSchema,
  });
}

export async function clearNotebookTab(tab: NotebookTab): Promise<NotebookClearResponse> {
  const { NotebookClearResponseSchema } = await import('../model/schemas');
  return httpClient.delete(`/me/notebook?tab=${encodeURIComponent(tab)}`, {
    schema: NotebookClearResponseSchema,
  });
}

export async function getResults(options?: GetResultsOptions): Promise<ResultsResponse> {
  const { ResultsResponseSchema } = await import('../model/schemas');
  const path = options?.cursor
    ? `/me/results?cursor=${encodeURIComponent(options.cursor)}`
    : '/me/results';
  return httpClient.get(path, {
    schema: ResultsResponseSchema,
    signal: options?.signal,
  });
}

export type GetLeaderboardServerOptions = {
  locale?: AppLocale | undefined;
  revalidate?: number | false | undefined;
  signal?: AbortSignal | undefined;
};

export async function getLeaderboard(options?: SignalOption): Promise<LeaderboardResponse> {
  const raw = await httpClient.get<unknown>('/leaderboard', {
    signal: options?.signal,
  });
  if (
    typeof raw === 'object' &&
    raw !== null &&
    'items' in raw &&
    'myPlace' in raw &&
    Array.isArray(raw.items) &&
    raw.items.length === 0 &&
    raw.myPlace === null
  ) {
    return { items: [], myPlace: null };
  }
  const { LeaderboardResponseSchema } = await import('../model/schemas');
  const parsed = LeaderboardResponseSchema.safeParse(raw);
  if (!parsed.success) {
    throw new ApiError({
      status: 502,
      code: 'INVALID_RESPONSE',
      message: 'Response validation failed',
      details: parsed.error.flatten(),
    });
  }
  return parsed.data;
}

export async function getLeaderboardServer(
  options?: GetLeaderboardServerOptions,
): Promise<LeaderboardResponse> {
  const { LeaderboardResponseSchema } = await import('../model/schemas');
  return serverFetch('/leaderboard', {
    revalidate: options?.revalidate ?? LEADERBOARD_REVALIDATE_SECONDS,
    tags: [LEADERBOARD_CACHE_TAG],
    locale: options?.locale,
    schema: LeaderboardResponseSchema,
    signal: options?.signal,
  });
}
