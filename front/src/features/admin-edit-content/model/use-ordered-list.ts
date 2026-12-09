'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { toast } from '@/shared/ui';
import {
  createOrdered,
  listOrdered,
  removeOrdered,
  reorderOrdered,
  updateOrdered,
} from '../api/ordered-content-api';
import { contentKeys } from './query-keys';
import type { ContentRow, OrderedListConfig } from './types';
import { useContentErrorMessage } from './use-content-error-message';

export function useOrderedList<TItem extends ContentRow>(config: OrderedListConfig<TItem>) {
  const t = useTranslations('admin.content');
  const queryClient = useQueryClient();
  const errorMessage = useContentErrorMessage();
  const key = contentKeys.list(config.endpoint);

  const query = useQuery<TItem[]>({
    queryKey: key,
    queryFn: ({ signal }) => listOrdered(config.endpoint, config.itemSchema, signal),
  });

  const create = useMutation({
    mutationFn: (payload: Record<string, unknown>) =>
      createOrdered(config.endpoint, config.itemSchema, payload),
    onSuccess: async () => {
      toast.success(t('created'));
      await queryClient.invalidateQueries({ queryKey: key });
    },
  });

  const update = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: Record<string, unknown> }) =>
      updateOrdered(config.endpoint, config.itemSchema, id, payload),
    onSuccess: async () => {
      toast.success(t('saved'));
      await queryClient.invalidateQueries({ queryKey: key });
    },
  });

  const remove = useMutation({
    mutationFn: (id: string) => removeOrdered(config.endpoint, id),
    onSuccess: async () => {
      toast.success(t('deleted'));
      await queryClient.invalidateQueries({ queryKey: key });
    },
    onError: async (error) => {
      toast.error(errorMessage(error));
      await queryClient.invalidateQueries({ queryKey: key });
    },
  });

  const reorder = useMutation({
    mutationFn: (ids: readonly string[]) => reorderOrdered(config.endpoint, config.itemSchema, ids),
    onSuccess: (items) => {
      queryClient.setQueryData<TItem[]>(key, items);
    },
    onError: async (error) => {
      toast.error(errorMessage(error));
      await queryClient.invalidateQueries({ queryKey: key });
    },
  });

  return { query, create, update, remove, reorder };
}
