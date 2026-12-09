import { LOCALES, type AppLocale } from '@/shared/i18n';
import type { I18nText } from './i18n-text';

export type LocaleDraft = Record<AppLocale, string>;
export type I18nInput = { uz: string; ru?: string; en?: string };

export const FORM_LOCALES: readonly AppLocale[] = LOCALES;

export function emptyLocaleDraft(): LocaleDraft {
  return { uz: '', ru: '', en: '' };
}

export function toLocaleDraft(text: I18nText | null | undefined): LocaleDraft {
  return { uz: text?.uz ?? '', ru: text?.ru ?? '', en: text?.en ?? '' };
}

export function toI18nInput(draft: LocaleDraft): I18nInput {
  const ru = draft.ru.trim();
  const en = draft.en.trim();
  return { uz: draft.uz.trim(), ...(ru ? { ru } : {}), ...(en ? { en } : {}) };
}

export function isLocaleDraftEmpty(draft: LocaleDraft): boolean {
  return FORM_LOCALES.every((locale) => draft[locale].trim() === '');
}

export function exceedsLocaleDraft(draft: LocaleDraft, max: number): boolean {
  return FORM_LOCALES.some((locale) => draft[locale].trim().length > max);
}
