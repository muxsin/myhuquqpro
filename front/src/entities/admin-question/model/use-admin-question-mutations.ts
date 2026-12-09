'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  createAdminQuestion,
  deleteAdminQuestion,
  importAdminQuestions,
  updateAdminQuestion,
} from '../api/admin-questions-api';
import { adminQuestionKeys } from './query-keys';
import type { AdminQuestionCreateInput, AdminQuestionInput } from './schemas';

export function useAdminQuestionMutations() {
  const queryClient = useQueryClient();
  const invalidate = () => queryClient.invalidateQueries({ queryKey: adminQuestionKeys.all });

  const create = useMutation({
    mutationFn: (input: AdminQuestionCreateInput) => createAdminQuestion(input),
    onSuccess: invalidate,
  });
  const update = useMutation({
    mutationFn: (params: { id: string; input: AdminQuestionInput }) =>
      updateAdminQuestion(params.id, params.input),
    onSuccess: invalidate,
  });
  const remove = useMutation({
    mutationFn: (id: string) => deleteAdminQuestion(id),
    onSuccess: invalidate,
  });
  const importItems = useMutation({
    mutationFn: (params: { items: readonly unknown[]; dryRun: boolean }) =>
      importAdminQuestions(params.items, params.dryRun),
    onSuccess: async (result) => {
      if (result.applied) await invalidate();
    },
  });

  return { create, update, remove, importItems };
}
