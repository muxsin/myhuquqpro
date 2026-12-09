import { z } from 'zod';
import { httpClient } from '@/shared/api';
import { LandingPageSchema, type LandingPage } from '../model/landing-fields';

const LANDING_ENDPOINT = '/admin/landing-pages';

export async function listLandingPages(signal?: AbortSignal): Promise<LandingPage[]> {
  const response = await httpClient.get(LANDING_ENDPOINT, {
    schema: z.object({ items: z.array(LandingPageSchema) }),
    signal,
  });
  return response.items;
}

export async function updateLandingPage(
  slug: string,
  payload: Record<string, unknown>,
): Promise<LandingPage> {
  const response = await httpClient.patch(
    `${LANDING_ENDPOINT}/${encodeURIComponent(slug)}`,
    payload,
    { schema: z.object({ item: LandingPageSchema }) },
  );
  return response.item;
}
