import { httpClient, serverFetch } from '@/shared/api';
import { LEADERBOARD_CACHE_TAG, LEADERBOARD_REVALIDATE_SECONDS } from '@/shared/config';
import type { AppLocale } from '@/shared/i18n';
import {
  ActiveAttemptResponseSchema,
  AttemptViewSchema,
  LeaderboardResponseSchema,
  NotebookClearResponseSchema,
  NotebookRemoveWrongResponseSchema,
  NotebookResponseSchema,
  NotebookSavedResponseSchema,
  ResultsResponseSchema,
  SubmitAnswerResponseSchema,
  ToggleFlagResponseSchema,
  type ActiveAttemptResponse,
  type AttemptView,
  type CreateAttemptBody,
  type LeaderboardResponse,
  type NotebookClearResponse,
  type NotebookRemoveWrongResponse,
  type NotebookResponse,
  type NotebookSavedResponse,
  type NotebookTab,
  type ResultsResponse,
  type SubmitAnswerBody,
  type SubmitAnswerResponse,
  type ToggleFlagBody,
  type ToggleFlagResponse,
} from '../model/schemas';

export type SignalOption = {
  signal?: AbortSignal | undefined;
};

export type GetResultsOptions = {
  cursor?: string | undefined;
  signal?: AbortSignal | undefined;
};

export function createAttempt(input: CreateAttemptBody): Promise<AttemptView> {
  return httpClient.post('/attempts', input, {
    schema: AttemptViewSchema,
  });
}

export function getActiveAttempt(options?: SignalOption): Promise<ActiveAttemptResponse> {
  return httpClient.get('/attempts/active', {
    schema: ActiveAttemptResponseSchema,
    signal: options?.signal,
  });
}

export function getAttempt(id: string, options?: SignalOption): Promise<AttemptView> {
  return httpClient.get(`/attempts/${encodeURIComponent(id)}`, {
    schema: AttemptViewSchema,
    signal: options?.signal,
  });
}

export function submitAttemptAnswer(
  id: string,
  input: SubmitAnswerBody,
): Promise<SubmitAnswerResponse> {
  return httpClient.post(`/attempts/${encodeURIComponent(id)}/answers`, input, {
    schema: SubmitAnswerResponseSchema,
  });
}

export function toggleAttemptFlag(id: string, input: ToggleFlagBody): Promise<ToggleFlagResponse> {
  return httpClient.post(`/attempts/${encodeURIComponent(id)}/flag`, input, {
    schema: ToggleFlagResponseSchema,
  });
}

export function finishAttempt(id: string): Promise<AttemptView> {
  return httpClient.post(`/attempts/${encodeURIComponent(id)}/finish`, undefined, {
    schema: AttemptViewSchema,
  });
}

export function getNotebook(
  tab: NotebookTab = 'wrong',
  options?: SignalOption,
): Promise<NotebookResponse> {
  return httpClient.get(`/me/notebook?tab=${encodeURIComponent(tab)}`, {
    schema: NotebookResponseSchema,
    signal: options?.signal,
  });
}

export function saveNotebookQuestion(questionId: string): Promise<NotebookSavedResponse> {
  return httpClient.put(`/me/notebook/saved/${encodeURIComponent(questionId)}`, undefined, {
    schema: NotebookSavedResponseSchema,
  });
}

export function unsaveNotebookQuestion(questionId: string): Promise<NotebookSavedResponse> {
  return httpClient.delete(`/me/notebook/saved/${encodeURIComponent(questionId)}`, {
    schema: NotebookSavedResponseSchema,
  });
}

export function removeWrongNotebookQuestion(
  questionId: string,
): Promise<NotebookRemoveWrongResponse> {
  return httpClient.delete(`/me/notebook/wrong/${encodeURIComponent(questionId)}`, {
    schema: NotebookRemoveWrongResponseSchema,
  });
}

export function clearNotebookTab(tab: NotebookTab): Promise<NotebookClearResponse> {
  return httpClient.delete(`/me/notebook?tab=${encodeURIComponent(tab)}`, {
    schema: NotebookClearResponseSchema,
  });
}

export function getResults(options?: GetResultsOptions): Promise<ResultsResponse> {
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

export function getLeaderboard(options?: SignalOption): Promise<LeaderboardResponse> {
  return httpClient.get('/leaderboard', {
    schema: LeaderboardResponseSchema,
    signal: options?.signal,
  });
}

export function getLeaderboardServer(
  options?: GetLeaderboardServerOptions,
): Promise<LeaderboardResponse> {
  return serverFetch('/leaderboard', {
    revalidate: options?.revalidate ?? LEADERBOARD_REVALIDATE_SECONDS,
    tags: [LEADERBOARD_CACHE_TAG],
    locale: options?.locale,
    schema: LeaderboardResponseSchema,
    signal: options?.signal,
  });
}
