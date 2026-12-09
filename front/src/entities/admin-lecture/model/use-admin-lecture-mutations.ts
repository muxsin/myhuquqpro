'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  createAdminLecture,
  deleteAdminLecture,
  reorderAdminLectures,
  updateAdminLecture,
} from '../api/admin-lectures-api';
import { adminLectureKeys } from './query-keys';
import type { AdminLectureCreateInput, AdminLectureInput } from './schemas';

export function useAdminLectureMutations() {
  const queryClient = useQueryClient();
  const invalidate = () => queryClient.invalidateQueries({ queryKey: adminLectureKeys.all });

  const create = useMutation({
    mutationFn: (input: AdminLectureCreateInput) => createAdminLecture(input),
    onSuccess: invalidate,
  });
  const update = useMutation({
    mutationFn: (params: { id: string; input: AdminLectureInput }) =>
      updateAdminLecture(params.id, params.input),
    onSuccess: invalidate,
  });
  const remove = useMutation({
    mutationFn: (id: string) => deleteAdminLecture(id),
    onSuccess: invalidate,
  });
  const reorder = useMutation({
    mutationFn: (params: { topicId: string; ids: readonly string[] }) =>
      reorderAdminLectures(params.topicId, params.ids),
    onSuccess: invalidate,
  });

  return { create, update, remove, reorder };
}
