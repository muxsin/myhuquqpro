import { httpClient } from '@/shared/api';
import {
  AdminOkResponseSchema,
  AdminTopicListResponseSchema,
  AdminTopicResponseSchema,
  type AdminTopic,
  type AdminTopicCreateInput,
  type AdminTopicInput,
  type AdminTopicListResponse,
} from '../model/schemas';

export function getAdminTopics(signal?: AbortSignal): Promise<AdminTopicListResponse> {
  return httpClient.get('/admin/topics', { schema: AdminTopicListResponseSchema, signal });
}

export async function createAdminTopic(input: AdminTopicCreateInput): Promise<AdminTopic> {
  const { topic } = await httpClient.post('/admin/topics', input, {
    schema: AdminTopicResponseSchema,
  });
  return topic;
}

export async function updateAdminTopic(id: string, input: AdminTopicInput): Promise<AdminTopic> {
  const { topic } = await httpClient.patch(`/admin/topics/${encodeURIComponent(id)}`, input, {
    schema: AdminTopicResponseSchema,
  });
  return topic;
}

export async function deleteAdminTopic(id: string): Promise<void> {
  await httpClient.delete(`/admin/topics/${encodeURIComponent(id)}`, {
    schema: AdminOkResponseSchema,
  });
}
