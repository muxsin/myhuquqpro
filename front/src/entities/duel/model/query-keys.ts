export const duelKeys = {
  all: ['duels'] as const,
  detail: (slug: string) => ['duels', 'detail', slug] as const,
  mine: () => ['duels', 'mine'] as const,
  mineList: (page: number, size: number) => ['duels', 'mine', page, size] as const,
};
