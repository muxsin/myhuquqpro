export const courseKeys = {
  all: ['course'] as const,
  list: (userKey = 'guest') => [...courseKeys.all, 'list', userKey] as const,
  workspacePrefix: (topicId: string) => [...courseKeys.all, 'workspace', topicId] as const,
  workspace: (topicId: string, userKey = 'guest') =>
    [...courseKeys.all, 'workspace', topicId, userKey] as const,
};
