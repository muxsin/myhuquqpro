'use client';

import { useTranslations } from 'next-intl';
import type { AdminArticleStatus } from '@/entities/article';
import { Button, ConfirmDialog } from '@/shared/ui';

type ArticleStatusActionsProps = {
  status: AdminArticleStatus;
  dirty: boolean;
  publishing: boolean;
  unpublishing: boolean;
  onPublish: () => Promise<void>;
  onUnpublish: () => Promise<void>;
  onDelete: () => Promise<void>;
};

export function ArticleStatusActions({
  status,
  dirty,
  publishing,
  unpublishing,
  onPublish,
  onUnpublish,
  onDelete,
}: ArticleStatusActionsProps) {
  const t = useTranslations('admin.articles.editor');
  const labels = { confirmLabel: t('confirm'), cancelLabel: t('cancel') };

  return (
    <div className="flex flex-wrap items-center gap-2">
      {status === 'draft' ? (
        <ConfirmDialog
          {...labels}
          variant="default"
          loading={publishing}
          title={t('publishTitle')}
          description={t('publishDescription')}
          onConfirm={onPublish}
          trigger={
            <Button variant="secondary" disabled={dirty}>
              {t('publish')}
            </Button>
          }
        />
      ) : (
        <ConfirmDialog
          {...labels}
          variant="default"
          loading={unpublishing}
          title={t('unpublishTitle')}
          description={t('unpublishDescription')}
          onConfirm={onUnpublish}
          trigger={<Button variant="secondary">{t('unpublish')}</Button>}
        />
      )}
      <ConfirmDialog
        {...labels}
        title={t('deleteTitle')}
        description={t('deleteDescription')}
        onConfirm={onDelete}
        trigger={<Button variant="ghost">{t('delete')}</Button>}
      />
    </div>
  );
}
