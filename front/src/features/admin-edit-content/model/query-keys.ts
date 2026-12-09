export const contentKeys = {
  all: ['admin-content'] as const,
  list: (endpoint: string) => [...contentKeys.all, endpoint] as const,
};
