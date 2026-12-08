export const lectureKeys = {
  all: ['lectures'] as const,
  list: () => [...lectureKeys.all, 'list'] as const,
};
