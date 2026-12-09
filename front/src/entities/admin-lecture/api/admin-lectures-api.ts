import { httpClient } from '@/shared/api';
import {
  ADMIN_LECTURE_PAGE_SIZE,
  AdminLectureDeleteResponseSchema,
  AdminLectureListResponseSchema,
  AdminLectureReorderResponseSchema,
  AdminLectureResponseSchema,
  type AdminLecture,
  type AdminLectureCreateInput,
  type AdminLectureInput,
  type AdminLectureListItem,
} from '../model/schemas';

function listPath(topicId: string, page: number): string {
  const params = new URLSearchParams({
    topic: topicId,
    page: String(page),
    size: String(ADMIN_LECTURE_PAGE_SIZE),
  });
  return `/admin/lectures?${params.toString()}`;
}

export async function getAdminLecturesByTopic(
  topicId: string,
  signal?: AbortSignal,
): Promise<AdminLectureListItem[]> {
  const first = await httpClient.get(listPath(topicId, 1), {
    schema: AdminLectureListResponseSchema,
    signal,
  });
  const items = [...first.items];
  const pages = Math.ceil(first.total / first.size);
  for (let page = 2; page <= pages; page += 1) {
    const next = await httpClient.get(listPath(topicId, page), {
      schema: AdminLectureListResponseSchema,
      signal,
    });
    items.push(...next.items);
  }
  return items.sort((a, b) => a.position - b.position);
}

export async function getAdminLecture(id: string, signal?: AbortSignal): Promise<AdminLecture> {
  const { lecture } = await httpClient.get(`/admin/lectures/${encodeURIComponent(id)}`, {
    schema: AdminLectureResponseSchema,
    signal,
  });
  return lecture;
}

export async function createAdminLecture(input: AdminLectureCreateInput): Promise<AdminLecture> {
  const { lecture } = await httpClient.post('/admin/lectures', input, {
    schema: AdminLectureResponseSchema,
  });
  return lecture;
}

export async function updateAdminLecture(
  id: string,
  input: AdminLectureInput,
): Promise<AdminLecture> {
  const { lecture } = await httpClient.patch(`/admin/lectures/${encodeURIComponent(id)}`, input, {
    schema: AdminLectureResponseSchema,
  });
  return lecture;
}

export async function deleteAdminLecture(id: string): Promise<void> {
  await httpClient.delete(`/admin/lectures/${encodeURIComponent(id)}`, {
    schema: AdminLectureDeleteResponseSchema,
  });
}

export async function reorderAdminLectures(
  topicId: string,
  ids: readonly string[],
): Promise<AdminLectureListItem[]> {
  const { items } = await httpClient.post(
    '/admin/lectures/reorder',
    { topicId, ids },
    { schema: AdminLectureReorderResponseSchema },
  );
  return items;
}
