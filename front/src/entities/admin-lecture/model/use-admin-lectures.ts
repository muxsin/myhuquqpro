'use client';

import { useQuery } from '@tanstack/react-query';
import { getAdminLecture, getAdminLecturesByTopic } from '../api/admin-lectures-api';
import { adminLectureKeys } from './query-keys';
import type { AdminLecture, AdminLectureListItem } from './schemas';

export function useAdminLectures(topicId: string) {
  return useQuery<AdminLectureListItem[]>({
    queryKey: adminLectureKeys.list(topicId),
    queryFn: ({ signal }) => getAdminLecturesByTopic(topicId, signal),
    enabled: topicId !== '',
  });
}

export function useAdminLecture(id: string | null) {
  return useQuery<AdminLecture>({
    queryKey: adminLectureKeys.detail(id ?? ''),
    queryFn: ({ signal }) => getAdminLecture(id ?? '', signal),
    enabled: id !== null,
  });
}
