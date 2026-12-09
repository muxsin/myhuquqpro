'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { createAdminTopic, deleteAdminTopic, updateAdminTopic } from '../api/admin-topics-api';
import { adminTopicKeys } from './query-keys';
import type { AdminTopicCreateInput, AdminTopicInput } from './schemas';

export function useAdminTopicMutations() {
  const queryClient = useQueryClient();
  const invalidate = () => queryClient.invalidateQueries({ queryKey: adminTopicKeys.all });

  const create = useMutation({
    mutationFn: (input: AdminTopicCreateInput) => createAdminTopic(input),
    onSuccess: invalidate,
  });
  const update = useMutation({
    mutationFn: (params: { id: string; input: AdminTopicInput }) =>
      updateAdminTopic(params.id, params.input),
    onSuccess: invalidate,
  });
  const remove = useMutation({
    mutationFn: (id: string) => deleteAdminTopic(id),
    onSuccess: invalidate,
  });

  return { create, update, remove };
}
