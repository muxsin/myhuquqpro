'use client';

import { useTranslations } from 'next-intl';
import { ArticleCard, type ArticleCardDto } from '@/entities/article';
import { cn } from '@/shared/lib';

export type RelatedArticlesProps = Readonly<{
  articles: readonly ArticleCardDto[];
  className?: string | undefined;
}>;

export function RelatedArticles({ articles, className }: RelatedArticlesProps) {
  const t = useTranslations('articles');
  const items = articles.slice(0, 3);

  if (items.length === 0) {
    return null;
  }

  return (
    <section aria-labelledby="related-articles-heading" className={cn('space-y-4', className)}>
      <h2 id="related-articles-heading" className="text-h3 text-foreground">
        {t('relatedTitle')}
      </h2>
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {items.map((article) => (
          <ArticleCard key={article.id} article={article} />
        ))}
      </div>
    </section>
  );
}
