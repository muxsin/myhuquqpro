import { z } from 'zod';
import type { AppLocale } from '@/shared/i18n';

const localizedStringSchema = z.string().trim().min(1);

export const I18nTextSchema = z.object({
  uz: localizedStringSchema,
  ru: localizedStringSchema.optional(),
  en: localizedStringSchema.optional(),
});

export type I18nText = z.infer<typeof I18nTextSchema>;

export function pickI18nText(text: I18nText, locale: AppLocale | string): string {
  if (locale === 'ru' && text.ru) {
    return text.ru;
  }
  if (locale === 'en' && text.en) {
    return text.en;
  }
  return text.uz;
}

export function formatThinSpace(n: number): string {
  if (!Number.isFinite(n)) {
    return '0';
  }
  const truncated = Math.trunc(n);
  const sign = truncated < 0 ? '-' : '';
  const digits = Math.abs(truncated)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, '\u2009');
  return `${sign}${digits}`;
}
