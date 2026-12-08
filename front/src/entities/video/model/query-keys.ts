export const videoKeys = {
  all: ['videos'] as const,
  list: (topic?: string) => [...videoKeys.all, 'list', topic ?? 'all'] as const,
};
