'use client';

import { useQuery } from '@tanstack/react-query';
import type { LandingSlug } from '@/shared/config';
import { getLandingPage } from '../api/get-landing';
import { landingKeys } from './query-keys';
import type { LandingPageResponse } from './schemas';

export type UseLandingPageOptions = {
  initialData?: LandingPageResponse | undefined;
};

export function useLandingPage(slug: LandingSlug, options?: UseLandingPageOptions) {
  return useQuery<LandingPageResponse>({
    queryKey: landingKeys.detail(slug),
    queryFn: ({ signal }) => getLandingPage(slug, { signal }),
    ...(options?.initialData !== undefined ? { initialData: options.initialData } : {}),
  });
}
