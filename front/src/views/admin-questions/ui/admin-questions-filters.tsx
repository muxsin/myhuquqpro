'use client';

import { useLocale, useTranslations } from 'next-intl';
import { QUESTION_BANKS, QUESTION_TYPES } from '@/entities/admin-question';
import type { AdminTopic } from '@/entities/admin-topic';
import { pickI18nText } from '@/shared/lib';
import { SearchInput, SelectField } from '@/shared/ui';
import { ALL, type ActiveFilter } from '../model/use-question-filters';

type AdminQuestionsFiltersProps = {
  topics: readonly AdminTopic[];
  topic: string;
  bank: string;
  type: string;
  active: ActiveFilter;
  onTopic: (value: string) => void;
  onBank: (value: string) => void;
  onType: (value: string) => void;
  onActive: (value: ActiveFilter) => void;
  onSearch: (value: string) => void;
};

export function AdminQuestionsFilters({
  topics,
  topic,
  bank,
  type,
  active,
  onTopic,
  onBank,
  onType,
  onActive,
  onSearch,
}: AdminQuestionsFiltersProps) {
  const t = useTranslations('admin.questions');
  const locale = useLocale();

  return (
    <div className="flex flex-col gap-3">
      <SearchInput
        className="max-w-sm"
        aria-label={t('search')}
        placeholder={t('search')}
        clearLabel={t('clearSearch')}
        onSearch={onSearch}
      />
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <SelectField
          label={t('filters.topic')}
          value={topic}
          onValueChange={onTopic}
          options={[
            { value: ALL, label: t('filterAll') },
            ...topics.map((item) => ({ value: item.id, label: pickI18nText(item.name, locale) })),
          ]}
        />
        <SelectField
          label={t('filters.bank')}
          value={bank}
          onValueChange={onBank}
          options={[
            { value: ALL, label: t('filterAll') },
            ...QUESTION_BANKS.map((item) => ({ value: item, label: t(`banks.${item}`) })),
          ]}
        />
        <SelectField
          label={t('filters.type')}
          value={type}
          onValueChange={onType}
          options={[
            { value: ALL, label: t('filterAll') },
            ...QUESTION_TYPES.map((item) => ({ value: item, label: t(`types.${item}`) })),
          ]}
        />
        <SelectField
          label={t('filters.status')}
          value={active}
          onValueChange={(value) => onActive(value as ActiveFilter)}
          options={[
            { value: ALL, label: t('filterAll') },
            { value: 'active', label: t('active') },
            { value: 'inactive', label: t('inactive') },
          ]}
        />
      </div>
    </div>
  );
}
