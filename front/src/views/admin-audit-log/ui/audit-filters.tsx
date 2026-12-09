'use client';

import { useState, type FormEvent } from 'react';
import { useTranslations } from 'next-intl';
import type { AuditLogFilters } from '@/entities/audit-entry';
import { Button, TextField } from '@/shared/ui';
import { AuditDateField } from './audit-date-field';

type AuditFiltersProps = {
  applied: AuditLogFilters;
  onApply: (filters: AuditLogFilters) => void;
};

type DraftFilters = Record<keyof AuditLogFilters, string>;

const EMPTY_DRAFT: DraftFilters = { actorId: '', entity: '', action: '', from: '', to: '' };

function toDraft(filters: AuditLogFilters): DraftFilters {
  return {
    actorId: filters.actorId ?? '',
    entity: filters.entity ?? '',
    action: filters.action ?? '',
    from: filters.from ?? '',
    to: filters.to ?? '',
  };
}

export function AuditFilters({ applied, onApply }: AuditFiltersProps) {
  const t = useTranslations('admin.auditLog.filters');
  const [draft, setDraft] = useState<DraftFilters>(() => toDraft(applied));

  const update = (key: keyof DraftFilters) => (value: string) =>
    setDraft((current) => ({ ...current, [key]: value }));

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    onApply({
      actorId: draft.actorId.trim() || undefined,
      entity: draft.entity.trim() || undefined,
      action: draft.action.trim() || undefined,
      from: draft.from || undefined,
      to: draft.to || undefined,
    });
  };

  const handleReset = () => {
    setDraft(EMPTY_DRAFT);
    onApply({});
  };

  return (
    <form
      onSubmit={handleSubmit}
      aria-label={t('label')}
      className="flex flex-col gap-4 rounded-card border border-border bg-card p-4"
    >
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <TextField
          label={t('actorId')}
          value={draft.actorId}
          onChange={(event) => update('actorId')(event.target.value)}
        />
        <TextField
          label={t('entity')}
          value={draft.entity}
          onChange={(event) => update('entity')(event.target.value)}
        />
        <TextField
          label={t('action')}
          value={draft.action}
          onChange={(event) => update('action')(event.target.value)}
        />
        <AuditDateField label={t('from')} value={draft.from} onChange={update('from')} />
        <AuditDateField label={t('to')} value={draft.to} onChange={update('to')} />
      </div>
      <div className="flex flex-wrap gap-2">
        <Button type="submit">{t('apply')}</Button>
        <Button type="button" variant="ghost" onClick={handleReset}>
          {t('reset')}
        </Button>
      </div>
    </form>
  );
}
