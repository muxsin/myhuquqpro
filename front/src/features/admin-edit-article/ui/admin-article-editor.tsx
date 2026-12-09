'use client';

import { useTranslations } from 'next-intl';
import { useState, type ReactNode } from 'react';
import { isForbiddenError } from '@/shared/api';
import { ROUTES } from '@/shared/config';
import { Link, useRouter } from '@/shared/i18n';
import {
  Badge,
  Button,
  ErrorState,
  FormError,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  toast,
} from '@/shared/ui';
import { FORM_LOCALES, inputFromForm, type FormLocale } from '../model/article-form';
import { useArticleEditor } from '../model/use-article-editor';
import { useArticleMutations } from '../model/use-article-mutations';
import { ArticleEditorSkeleton } from './article-editor-skeleton';
import { ArticleLocaleFields } from './article-locale-fields';
import { ArticleMetaFields } from './article-meta-fields';
import { ArticleStatusActions } from './article-status-actions';

type AdminArticleEditorProps = {
  articleId?: string | undefined;
  renderHtml: (html: string) => ReactNode;
};

export function AdminArticleEditor({ articleId, renderHtml }: AdminArticleEditorProps) {
  const t = useTranslations('admin.articles.editor');
  const router = useRouter();
  const [activeLocale, setActiveLocale] = useState<FormLocale>('uz');
  const editor = useArticleEditor(articleId);
  const { save, publish, unpublish, remove } = useArticleMutations(articleId);

  const heading = (
    <h1 className="text-h2 text-foreground">{articleId ? t('titleEdit') : t('titleNew')}</h1>
  );
  const backLink = (
    <Link href={ROUTES.adminArticles} className="text-body2-m text-primary hover:underline">
      {t('back')}
    </Link>
  );

  if (articleId && editor.articleQuery.isPending) {
    return (
      <section className="flex flex-col gap-4">
        {heading}
        <ArticleEditorSkeleton />
      </section>
    );
  }

  if (articleId && editor.articleQuery.isError) {
    const forbidden = isForbiddenError(editor.articleQuery.error);
    return (
      <section className="flex flex-col gap-4">
        {heading}
        <ErrorState
          title={forbidden ? t('forbiddenTitle') : t('loadErrorTitle')}
          description={forbidden ? t('forbiddenDescription') : t('loadErrorDescription')}
          retryLabel={t('retry')}
          onRetry={forbidden ? undefined : () => void editor.articleQuery.refetch()}
        />
        {backLink}
      </section>
    );
  }

  const article = editor.article;

  const handleSave = async () => {
    if (!editor.validate()) {
      return;
    }
    try {
      const saved = await save.mutateAsync(inputFromForm(editor.values, editor.slugLocked));
      toast.success(t('saved'));
      if (!articleId) {
        router.replace(ROUTES.adminArticle(saved.id));
      }
    } catch {
      return;
    }
  };

  const runAction = (action: () => Promise<unknown>, message: string) => async () => {
    try {
      await action();
      toast.success(message);
    } catch (error) {
      toast.error(isForbiddenError(error) ? t('forbiddenTitle') : t('actionFailed'));
      throw error;
    }
  };

  const handleDelete = async () => {
    try {
      await remove.mutateAsync();
      toast.success(t('deleted'));
      router.replace(ROUTES.adminArticles);
    } catch (error) {
      toast.error(isForbiddenError(error) ? t('forbiddenTitle') : t('actionFailed'));
      throw error;
    }
  };

  const saveError = save.isError
    ? isForbiddenError(save.error)
      ? t('forbiddenTitle')
      : t('saveFailed')
    : null;

  return (
    <section className="flex flex-col gap-6">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          {heading}
          {article ? (
            <Badge variant={article.status === 'published' ? 'success' : 'neutral'}>
              {t(`status.${article.status}`)}
            </Badge>
          ) : null}
        </div>
        {article ? (
          <ArticleStatusActions
            status={article.status}
            dirty={editor.dirty}
            publishing={publish.isPending}
            unpublishing={unpublish.isPending}
            onPublish={runAction(() => publish.mutateAsync(), t('published'))}
            onUnpublish={runAction(() => unpublish.mutateAsync(), t('unpublished'))}
            onDelete={handleDelete}
          />
        ) : null}
      </header>

      <ArticleMetaFields
        values={editor.values}
        errors={editor.errors}
        slugLocked={editor.slugLocked}
        onChange={editor.patch}
      />

      <Tabs value={activeLocale} onValueChange={(value) => setActiveLocale(value as FormLocale)}>
        <TabsList aria-label={t('localesLabel')}>
          {FORM_LOCALES.map((locale) => (
            <TabsTrigger key={locale} value={locale}>
              {t(`locales.${locale}`)}
            </TabsTrigger>
          ))}
        </TabsList>
        {FORM_LOCALES.map((locale) => (
          <TabsContent key={locale} value={locale}>
            <ArticleLocaleFields
              renderHtml={renderHtml}
              locale={locale}
              values={editor.values}
              errors={editor.errors}
              onChange={editor.setLocalized}
            />
          </TabsContent>
        ))}
      </Tabs>

      <FormError message={saveError} />
      {article?.status === 'draft' && editor.dirty ? (
        <p className="text-body2-s text-muted-foreground">{t('saveFirst')}</p>
      ) : null}
      <div className="flex flex-wrap items-center gap-3">
        <Button
          loading={save.isPending}
          disabled={Boolean(articleId) && !editor.dirty}
          onClick={() => void handleSave()}
        >
          {t('save')}
        </Button>
        {backLink}
      </div>
    </section>
  );
}
