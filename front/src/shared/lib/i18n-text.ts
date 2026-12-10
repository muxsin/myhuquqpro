import type { AppLocale } from '@/shared/i18n';
import type { I18nText } from './i18n-text-schema';

export type { I18nText };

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
