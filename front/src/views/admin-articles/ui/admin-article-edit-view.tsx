'use client';

import { AdminArticleEditor } from '@/features/admin-edit-article';
import { ArticleBody } from '@/widgets/article-body';

type AdminArticleEditViewProps = {
  articleId?: string | undefined;
};

function renderHtml(html: string) {
  return <ArticleBody html={html} />;
}

export function AdminArticleEditView({ articleId }: AdminArticleEditViewProps) {
  return <AdminArticleEditor articleId={articleId} renderHtml={renderHtml} />;
}
