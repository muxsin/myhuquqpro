import { httpClient, serverFetch } from '@/shared/api';
import type { AppLocale } from '@/shared/i18n';
import {
  CourseListResponseSchema,
  CourseWorkspaceResponseSchema,
  MarkCourseReadResponseSchema,
  type CourseListResponse,
  type CourseWorkspaceResponse,
  type MarkCourseReadResponse,
} from '../model/schemas';

export type CourseRequestOptions = {
  signal?: AbortSignal | undefined;
};

export type CourseServerOptions = {
  locale?: AppLocale | undefined;
  signal?: AbortSignal | undefined;
};

export function getCourseList(options?: CourseRequestOptions): Promise<CourseListResponse> {
  return httpClient.get('/course', {
    schema: CourseListResponseSchema,
    signal: options?.signal,
  });
}

export function getCourseListServer(options?: CourseServerOptions): Promise<CourseListResponse> {
  return serverFetch('/course', {
    cache: 'no-store',
    locale: options?.locale,
    schema: CourseListResponseSchema,
    signal: options?.signal,
  });
}

export function getCourseWorkspace(
  topicId: string,
  options?: CourseRequestOptions,
): Promise<CourseWorkspaceResponse> {
  return httpClient.get(`/course/${encodeURIComponent(topicId)}`, {
    schema: CourseWorkspaceResponseSchema,
    signal: options?.signal,
  });
}

export function getCourseWorkspaceServer(
  topicId: string,
  options?: CourseServerOptions,
): Promise<CourseWorkspaceResponse> {
  return serverFetch(`/course/${encodeURIComponent(topicId)}`, {
    cache: 'no-store',
    locale: options?.locale,
    schema: CourseWorkspaceResponseSchema,
    signal: options?.signal,
  });
}

export function markCourseRead(topicId: string): Promise<MarkCourseReadResponse> {
  return httpClient.post(`/course/${encodeURIComponent(topicId)}/read`, undefined, {
    schema: MarkCourseReadResponseSchema,
  });
}
