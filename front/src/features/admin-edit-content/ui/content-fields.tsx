'use client';

import { useTranslations } from 'next-intl';
import { Checkbox, SelectField, TextAreaField, TextField } from '@/shared/ui';
import { CONTENT_LOCALES, type Draft, type DraftErrors } from '../model/draft';
import type { ContentField } from '../model/types';
import { useSectionTranslations } from '../model/use-section-translations';

export type ContentFieldsProps = {
  fields: readonly ContentField[];
  draft: Draft;
  errors: DraftErrors;
  namespace: string;
  onChange: (key: string, value: string) => void;
  labelSuffix?: string | undefined;
};

export function ContentFields({
  fields,
  draft,
  errors,
  namespace,
  onChange,
  labelSuffix,
}: ContentFieldsProps) {
  const t = useSectionTranslations(namespace);
  const tc = useTranslations('admin.content');

  const errorText = (key: string) => {
    const code = errors[key];
    return code ? tc(`fieldErrors.${code}`) : undefined;
  };
  const withSuffix = (label: string) => (labelSuffix ? `${label} ${labelSuffix}` : label);

  return (
    <>
      {fields.map((field) => {
        const label = withSuffix(t(`fields.${field.name}`));

        if (field.kind === 'i18n' || field.kind === 'i18nArea') {
          const Control = field.kind === 'i18n' ? TextField : TextAreaField;
          return (
            <fieldset key={field.name} className="grid gap-3">
              <legend className="text-label-m text-foreground">{label}</legend>
              {CONTENT_LOCALES.map((locale) => {
                const key = `${field.name}.${locale}`;
                return (
                  <Control
                    key={key}
                    label={tc('localized', { field: label, locale: locale.toUpperCase() })}
                    value={draft[key] ?? ''}
                    error={errorText(key)}
                    maxLength={field.maxLength}
                    onChange={(event) => onChange(key, event.target.value)}
                  />
                );
              })}
            </fieldset>
          );
        }

        if (field.kind === 'textarea') {
          return (
            <TextAreaField
              key={field.name}
              label={label}
              value={draft[field.name] ?? ''}
              error={errorText(field.name)}
              maxLength={field.maxLength}
              onChange={(event) => onChange(field.name, event.target.value)}
            />
          );
        }

        if (field.kind === 'select') {
          return (
            <SelectField
              key={field.name}
              label={label}
              value={draft[field.name] ?? ''}
              error={errorText(field.name)}
              onValueChange={(value) => onChange(field.name, value)}
              options={(field.options ?? []).map((option) => ({
                value: option.value,
                label: t(option.labelKey),
              }))}
            />
          );
        }

        if (field.kind === 'checkbox') {
          return (
            <Checkbox
              key={field.name}
              label={label}
              checked={draft[field.name] === 'true'}
              onCheckedChange={(checked) =>
                onChange(field.name, checked === true ? 'true' : 'false')
              }
            />
          );
        }

        return (
          <TextField
            key={field.name}
            label={label}
            type={field.kind === 'number' ? 'number' : 'text'}
            inputMode={field.kind === 'number' ? 'numeric' : undefined}
            min={field.min}
            max={field.max}
            value={draft[field.name] ?? ''}
            error={errorText(field.name)}
            maxLength={field.kind === 'number' ? undefined : field.maxLength}
            onChange={(event) => onChange(field.name, event.target.value)}
          />
        );
      })}
    </>
  );
}
