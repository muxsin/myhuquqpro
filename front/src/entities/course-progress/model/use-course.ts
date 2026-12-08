'use client';

import { useQuery } from '@tanstack/react-query';
import { getCourseList, getCourseWorkspace } from '../api/course-api';
import { courseKeys } from '../model/query-keys';
import type { CourseListResponse, CourseWorkspaceResponse } from '../model/schemas';

export type UseCourseListOptions = {
  initialData?: CourseListResponse | undefined;
};

export function useCourseList(options?: UseCourseListOptions) {
  const initialData = options?.initialData;
  const query = useQuery<CourseListResponse>({
    queryKey: courseKeys.list(),
    queryFn: ({ signal }) => getCourseList({ signal }),
    ...(initialData !== undefined ? { initialData, initialDataUpdatedAt: 0 } : {}),
  });

  return {
    ...query,
    topics: query.data?.topics ?? [],
  };
}

export type UseCourseWorkspaceOptions = {
  initialData?: CourseWorkspaceResponse | undefined;
  enabled?: boolean | undefined;
};

export function useCourseWorkspace(topicId: string, options?: UseCourseWorkspaceOptions) {
  const initialData = options?.initialData;
  return useQuery<CourseWorkspaceResponse>({
    queryKey: courseKeys.workspace(topicId),
    queryFn: ({ signal }) => getCourseWorkspace(topicId, { signal }),
    enabled: (options?.enabled ?? true) && Boolean(topicId),
    retry: false,
    ...(initialData !== undefined ? { initialData, initialDataUpdatedAt: 0 } : {}),
  });
}
