'use client';

import { useQuery } from '@tanstack/react-query';
import { getCourseList, getCourseWorkspace } from '../api/course-api';
import { courseKeys } from '../model/query-keys';
import type { CourseListResponse, CourseWorkspaceResponse } from '../model/schemas';

export type UseCourseListOptions = {
  initialData?: CourseListResponse | undefined;
  enabled?: boolean | undefined;
  userKey?: string | undefined;
};

export function useCourseList(options?: UseCourseListOptions) {
  const userKey = options?.userKey ?? 'guest';
  const initialData = userKey === 'guest' ? options?.initialData : undefined;
  const query = useQuery<CourseListResponse>({
    queryKey: courseKeys.list(userKey),
    queryFn: ({ signal }) => getCourseList({ signal }),
    enabled: options?.enabled ?? true,
    ...(initialData !== undefined ? { initialData } : {}),
  });

  return {
    ...query,
    topics: query.data?.topics ?? [],
  };
}

export type UseCourseWorkspaceOptions = {
  initialData?: CourseWorkspaceResponse | undefined;
  enabled?: boolean | undefined;
  userKey?: string | undefined;
};

export function useCourseWorkspace(topicId: string, options?: UseCourseWorkspaceOptions) {
  const userKey = options?.userKey ?? 'guest';
  const initialData = userKey === 'guest' ? options?.initialData : undefined;
  return useQuery<CourseWorkspaceResponse>({
    queryKey: courseKeys.workspace(topicId, userKey),
    queryFn: ({ signal }) => getCourseWorkspace(topicId, { signal }),
    enabled: (options?.enabled ?? true) && Boolean(topicId),
    retry: false,
    ...(initialData !== undefined ? { initialData } : {}),
  });
}
