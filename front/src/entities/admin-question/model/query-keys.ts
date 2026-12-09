import type { AdminQuestionsQuery } from './schemas';

export const adminQuestionKeys = {
  all: ['admin-questions'] as const,
  list: (query: AdminQuestionsQuery) => [...adminQuestionKeys.all, 'list', query] as const,
};
