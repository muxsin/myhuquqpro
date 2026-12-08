export const lawKeys = {
  all: ['laws'] as const,
  list: () => [...lawKeys.all, 'list'] as const,
};

export const consultingKeys = {
  all: ['consulting'] as const,
  list: () => [...consultingKeys.all, 'list'] as const,
};
