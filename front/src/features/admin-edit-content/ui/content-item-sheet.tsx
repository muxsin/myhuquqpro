'use client';

import { useTranslations } from 'next-intl';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/shared/ui';
import type { ContentField } from '../model/types';
import { ContentItemForm } from './content-item-form';

export type ContentItemSheetProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  namespace: string;
  fields: readonly ContentField[];
  source: Record<string, unknown> | null;
  save: (payload: Record<string, unknown>) => Promise<unknown>;
};

export function ContentItemSheet({
  open,
  onOpenChange,
  title,
  namespace,
  fields,
  source,
  save,
}: ContentItemSheetProps) {
  const t = useTranslations('admin.content');

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent closeLabel={t('close')} size="wide" className="overflow-y-auto">
        <SheetHeader>
          <SheetTitle>{title}</SheetTitle>
          <SheetDescription className="sr-only">{title}</SheetDescription>
        </SheetHeader>
        <ContentItemForm
          fields={fields}
          namespace={namespace}
          source={source}
          save={save}
          onSaved={() => onOpenChange(false)}
          onCancel={() => onOpenChange(false)}
        />
      </SheetContent>
    </Sheet>
  );
}
