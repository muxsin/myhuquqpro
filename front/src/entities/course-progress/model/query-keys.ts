export const courseKeys = {
  all: ['course'] as const,
  list: () => [...courseKeys.all, 'list'] as const,
  workspace: (topicId: string) => [...courseKeys.all, 'workspace', topicId] as const,
};
