'use client';

import { Trash2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { NotebookTab } from '@/entities/attempt';
import { Button, ConfirmDialog } from '@/shared/ui';
import { useClearNotebook } from '../model/use-clear-notebook';

export type ClearNotebookButtonProps = Readonly<{
  tab: NotebookTab;
  disabled?: boolean | undefined;
  className?: string | undefined;
}>;

export function ClearNotebookButton({
  tab,
  disabled = false,
  className,
}: ClearNotebookButtonProps) {
  const t = useTranslations('practice');
  const { clearTab, isPending } = useClearNotebook(tab);

  return (
    <ConfirmDialog
      title={t('notebookClearTitle')}
      description={t('notebookClearDescription')}
      confirmLabel={t('notebookClearConfirm')}
      cancelLabel={t('notebookClearCancel')}
      loading={isPending}
      onConfirm={async () => {
        await clearTab();
      }}
      trigger={
        <Button type="button" variant="outline" size="sm" disabled={disabled} className={className}>
          <Trash2 className="size-4" aria-hidden="true" />
          <span>{t('notebookClear')}</span>
        </Button>
      }
    />
  );
}
