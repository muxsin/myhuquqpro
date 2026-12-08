export const cheatsheetKeys = {
  all: ['cheatsheet'] as const,
  list: () => [...cheatsheetKeys.all, 'list'] as const,
};
