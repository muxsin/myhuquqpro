import type { NotebookTab } from './schemas';

export const attemptKeys = {
  all: ['attempts'] as const,
  active: () => [...attemptKeys.all, 'active'] as const,
  detail: (id: string) => [...attemptKeys.all, 'detail', id] as const,
};

export const notebookKeys = {
  all: ['notebook'] as const,
  tab: (tab: NotebookTab) => [...notebookKeys.all, tab] as const,
};

export const resultsKeys = {
  all: ['results'] as const,
  list: (cursor?: string) => [...resultsKeys.all, 'list', cursor ?? null] as const,
};

export const leaderboardKeys = {
  all: ['leaderboard'] as const,
  top: () => [...leaderboardKeys.all, 'top'] as const,
};
