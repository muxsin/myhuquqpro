import { useTranslations } from 'next-intl';
import { ArticleCard, ArticleServiceCard, type ArticleCardDto } from '@/entities/article';
import { ROUTES } from '@/shared/config';
import { Link } from '@/shared/i18n';
import { Button } from '@/shared/ui';

export type HomeArticlesProps = Readonly<{
  articles: readonly ArticleCardDto[];
}>;

export function HomeArticles({ articles }: HomeArticlesProps) {
  const t = useTranslations('homeArticles');
  const latest = articles.slice(0, 3);

  if (latest.length === 0) {
    return null;
  }

  return (
    <section aria-labelledby="home-articles-heading" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="home-articles-heading" className="text-h2 text-foreground">
          {t('title')}
        </h2>
        <Button asChild variant="outline">
          <Link href={ROUTES.articles}>{t('allLink')}</Link>
        </Button>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
        {latest.map((article) => (
          <ArticleCard key={article.id} article={article} />
        ))}
        <ArticleServiceCard />
      </div>
    </section>
  );
}
