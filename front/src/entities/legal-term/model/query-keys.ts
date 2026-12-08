export const legalTermKeys = {
  all: ['legal-english'] as const,
  list: () => [...legalTermKeys.all, 'list'] as const,
};
