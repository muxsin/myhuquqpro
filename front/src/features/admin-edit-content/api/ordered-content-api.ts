import { z } from 'zod';
import { httpClient } from '@/shared/api';
import type { ContentRow } from '../model/types';

function itemPath(endpoint: string, id: string): string {
  return `${endpoint}/${encodeURIComponent(id)}`;
}

function listSchema<TItem extends ContentRow>(schema: z.ZodType<TItem>) {
  return z.object({ items: z.array(schema) });
}

export async function listOrdered<TItem extends ContentRow>(
  endpoint: string,
  schema: z.ZodType<TItem>,
  signal?: AbortSignal,
): Promise<TItem[]> {
  const response = await httpClient.get(endpoint, { schema: listSchema(schema), signal });
  return response.items;
}

export async function createOrdered<TItem extends ContentRow>(
  endpoint: string,
  schema: z.ZodType<TItem>,
  payload: Record<string, unknown>,
): Promise<TItem> {
  const response = await httpClient.post(endpoint, payload, {
    schema: z.object({ item: schema }),
  });
  return response.item;
}

export async function updateOrdered<TItem extends ContentRow>(
  endpoint: string,
  schema: z.ZodType<TItem>,
  id: string,
  payload: Record<string, unknown>,
): Promise<TItem> {
  const response = await httpClient.patch(itemPath(endpoint, id), payload, {
    schema: z.object({ item: schema }),
  });
  return response.item;
}

export async function removeOrdered(endpoint: string, id: string): Promise<void> {
  await httpClient.delete(itemPath(endpoint, id), { schema: z.object({ id: z.string() }) });
}

export async function reorderOrdered<TItem extends ContentRow>(
  endpoint: string,
  schema: z.ZodType<TItem>,
  ids: readonly string[],
): Promise<TItem[]> {
  const response = await httpClient.post(
    `${endpoint}/reorder`,
    { ids },
    { schema: listSchema(schema) },
  );
  return response.items;
}
