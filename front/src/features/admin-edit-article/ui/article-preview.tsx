'use client';

import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { ErrorState, Skeleton } from '@/shared/ui';
import { useArticlePreview } from '../model/use-article-preview';

type ArticlePreviewProps = {
  markdown: string;
  renderHtml: (html: string) => ReactNode;
};

export function ArticlePreview({ markdown, renderHtml }: ArticlePreviewProps) {
  const t = useTranslations('admin.articles.editor');
  const preview = useArticlePreview(markdown);

  let content;
  if (!preview.enabled) {
    content = <p className="text-body2-s text-muted-foreground">{t('previewEmpty')}</p>;
  } else if (preview.isError) {
    content = <ErrorState title={t('previewError')} className="border-0 px-0 py-4" />;
  } else if (!preview.data || preview.pending) {
    content = (
      <div className="flex flex-col gap-3" aria-busy="true">
        <Skeleton className="h-6 w-1/2" />
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-5/6" />
        <Skeleton className="h-4 w-2/3" />
      </div>
    );
  } else {
    content = renderHtml(preview.data.html);
  }

  return (
    <section
      aria-label={t('preview')}
      className="min-h-64 rounded-card border border-border bg-card p-4"
    >
      <h3 className="mb-3 text-label-m text-muted-foreground">{t('preview')}</h3>
      {content}
    </section>
  );
}
