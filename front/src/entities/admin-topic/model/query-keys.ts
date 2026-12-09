export const adminTopicKeys = {
  all: ['admin-topics'] as const,
  list: () => [...adminTopicKeys.all, 'list'] as const,
};
