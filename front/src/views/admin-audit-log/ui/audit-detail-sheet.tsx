'use client';

import { useFormatter, useTranslations } from 'next-intl';
import type { AuditEntry } from '@/entities/audit-entry';
import {
  DetailList,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/shared/ui';
import { AuditJsonBlock } from './audit-json-block';

type AuditDetailSheetProps = {
  entry: AuditEntry | null;
  onClose: () => void;
};

export function AuditDetailSheet({ entry, onClose }: AuditDetailSheetProps) {
  const t = useTranslations('admin.auditLog');
  const format = useFormatter();

  return (
    <Sheet open={entry !== null} onOpenChange={(open) => (open ? undefined : onClose())}>
      <SheetContent closeLabel={t('detail.close')} className="w-full overflow-y-auto sm:w-[32rem]">
        {entry ? (
          <>
            <SheetHeader>
              <SheetTitle>{t('detail.title')}</SheetTitle>
              <SheetDescription>{entry.action}</SheetDescription>
            </SheetHeader>
            <DetailList
              items={[
                {
                  id: 'time',
                  label: t('columns.time'),
                  value: format.dateTime(new Date(entry.createdAt), {
                    dateStyle: 'medium',
                    timeStyle: 'medium',
                    timeZone: 'Asia/Tashkent',
                  }),
                },
                {
                  id: 'actor',
                  label: t('columns.actor'),
                  value: entry.actorName ?? entry.actorId ?? t('system'),
                },
                { id: 'entity', label: t('columns.entity'), value: entry.entity },
                { id: 'entityId', label: t('columns.entityId'), value: entry.entityId ?? '—' },
                { id: 'ip', label: t('detail.ip'), value: entry.ip ?? '—' },
              ]}
            />
            <AuditJsonBlock
              label={t('detail.before')}
              value={entry.before}
              emptyLabel={t('detail.none')}
            />
            <AuditJsonBlock
              label={t('detail.after')}
              value={entry.after}
              emptyLabel={t('detail.none')}
            />
          </>
        ) : null}
      </SheetContent>
    </Sheet>
  );
}
