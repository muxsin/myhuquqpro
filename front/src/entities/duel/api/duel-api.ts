import { httpClient } from '@/shared/api';
import { DUEL_PAGE_SIZE_DEFAULT } from '@/shared/config';
import {
  CreateDuelResponseSchema,
  DuelViewResponseSchema,
  JoinDuelResponseSchema,
  MyDuelsResponseSchema,
  type CreateDuelBody,
  type CreateDuelResponse,
  type DuelViewResponse,
  type JoinDuelResponse,
  type MyDuelsResponse,
} from '../model/schemas';

export type DuelRequestOptions = {
  signal?: AbortSignal | undefined;
};

export type GetMyDuelsOptions = {
  page?: number | undefined;
  size?: number | undefined;
  signal?: AbortSignal | undefined;
};

export function createDuel(input: CreateDuelBody): Promise<CreateDuelResponse> {
  return httpClient.post('/duels', input, {
    schema: CreateDuelResponseSchema,
  });
}

export function getDuel(slug: string, options?: DuelRequestOptions): Promise<DuelViewResponse> {
  return httpClient.get(`/duels/${encodeURIComponent(slug)}`, {
    schema: DuelViewResponseSchema,
    signal: options?.signal,
  });
}

export function joinDuel(slug: string): Promise<JoinDuelResponse> {
  return httpClient.post(`/duels/${encodeURIComponent(slug)}/join`, undefined, {
    schema: JoinDuelResponseSchema,
  });
}

export function getMyDuels(options?: GetMyDuelsOptions): Promise<MyDuelsResponse> {
  const page = options?.page ?? 1;
  const size = options?.size ?? DUEL_PAGE_SIZE_DEFAULT;
  return httpClient.get(
    `/me/duels?page=${encodeURIComponent(String(page))}&size=${encodeURIComponent(String(size))}`,
    {
      schema: MyDuelsResponseSchema,
      signal: options?.signal,
    },
  );
}
