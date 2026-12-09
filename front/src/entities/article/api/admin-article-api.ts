import { httpClient } from '@/shared/api';
import {
  AdminArticleListResponseSchema,
  AdminArticleResponseSchema,
  AdminDeleteArticleResponseSchema,
  ArticlePreviewResponseSchema,
  type AdminArticleDetail,
  type AdminArticleInput,
  type AdminArticleListResponse,
  type AdminArticlesQuery,
  type ArticlePreviewResponse,
} from '../model/admin-schemas';

export const ADMIN_ARTICLES_PAGE_SIZE = 20;

function buildListPath(query: AdminArticlesQuery): string {
  const params = new URLSearchParams();
  if (query.status) {
    params.set('status', query.status);
  }
  if (query.q) {
    params.set('q', query.q);
  }
  params.set('page', String(query.page ?? 1));
  params.set('size', String(query.size ?? ADMIN_ARTICLES_PAGE_SIZE));
  return `/admin/articles?${params.toString()}`;
}

export function getAdminArticles(
  query: AdminArticlesQuery,
  signal?: AbortSignal,
): Promise<AdminArticleListResponse> {
  return httpClient.get(buildListPath(query), { schema: AdminArticleListResponseSchema, signal });
}

export async function getAdminArticle(
  id: string,
  signal?: AbortSignal,
): Promise<AdminArticleDetail> {
  const { article } = await httpClient.get(`/admin/articles/${encodeURIComponent(id)}`, {
    schema: AdminArticleResponseSchema,
    signal,
  });
  return article;
}

export function previewArticle(
  markdown: string,
  signal?: AbortSignal,
): Promise<ArticlePreviewResponse> {
  return httpClient.post(
    '/admin/articles/preview',
    { markdown },
    { schema: ArticlePreviewResponseSchema, signal },
  );
}

export async function createAdminArticle(input: AdminArticleInput): Promise<AdminArticleDetail> {
  const { article } = await httpClient.post('/admin/articles', input, {
    schema: AdminArticleResponseSchema,
  });
  return article;
}

export async function updateAdminArticle(
  id: string,
  input: Partial<AdminArticleInput>,
): Promise<AdminArticleDetail> {
  const { article } = await httpClient.patch(`/admin/articles/${encodeURIComponent(id)}`, input, {
    schema: AdminArticleResponseSchema,
  });
  return article;
}

export async function publishAdminArticle(id: string): Promise<AdminArticleDetail> {
  const { article } = await httpClient.post(
    `/admin/articles/${encodeURIComponent(id)}/publish`,
    undefined,
    { schema: AdminArticleResponseSchema },
  );
  return article;
}

export async function unpublishAdminArticle(id: string): Promise<AdminArticleDetail> {
  const { article } = await httpClient.post(
    `/admin/articles/${encodeURIComponent(id)}/unpublish`,
    undefined,
    { schema: AdminArticleResponseSchema },
  );
  return article;
}

export async function deleteAdminArticle(id: string): Promise<void> {
  await httpClient.delete(`/admin/articles/${encodeURIComponent(id)}`, {
    schema: AdminDeleteArticleResponseSchema,
  });
}
