import type { LandingSlug } from '@/shared/config';

export const landingKeys = {
  all: ['landing'] as const,
  detail: (slug: LandingSlug) => [...landingKeys.all, slug] as const,
};
