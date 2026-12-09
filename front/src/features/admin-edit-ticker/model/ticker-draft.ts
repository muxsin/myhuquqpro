import {
  TICKER_MAX_LINES,
  TICKER_TEXT_MAX,
  TICKER_URL_MAX,
  type Ticker,
  type TickerLineInput,
} from '../api/ticker-api';

export const TICKER_LOCALES = ['uz', 'ru', 'en'] as const;
export type TickerLocale = (typeof TICKER_LOCALES)[number];

export type TickerLineDraft = {
  key: number;
  text: Record<TickerLocale, string>;
  url: string;
};

export type TickerErrorCode = 'required' | 'tooLong' | 'url';
export type TickerLineErrors = Partial<Record<TickerLocale | 'url', TickerErrorCode>>;

export { TICKER_MAX_LINES };

export function linesToDrafts(ticker: Ticker): TickerLineDraft[] {
  return ticker.lines.map((line, key) => ({
    key,
    text: { uz: line.text.uz, ru: line.text.ru ?? '', en: line.text.en ?? '' },
    url: line.url ?? '',
  }));
}

export function emptyLineDraft(key: number): TickerLineDraft {
  return { key, text: { uz: '', ru: '', en: '' }, url: '' };
}

function isHttpsUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && url.hostname.length > 0 && !url.username && !url.password;
  } catch {
    return false;
  }
}

export type TickerBuildResult =
  { ok: true; lines: TickerLineInput[] } | { ok: false; errors: Record<number, TickerLineErrors> };

export function buildTickerLines(drafts: readonly TickerLineDraft[]): TickerBuildResult {
  const errors: Record<number, TickerLineErrors> = {};
  const lines: TickerLineInput[] = [];

  for (const draft of drafts) {
    const lineErrors: TickerLineErrors = {};
    const text: { uz: string; ru?: string; en?: string } = { uz: draft.text.uz.trim() };

    for (const locale of TICKER_LOCALES) {
      const value = draft.text[locale].trim();
      if (value.length > TICKER_TEXT_MAX) lineErrors[locale] = 'tooLong';
      else if (locale === 'uz' && value === '') lineErrors.uz = 'required';
      else if (locale !== 'uz' && value !== '') text[locale] = value;
    }

    const url = draft.url.trim();
    if (url !== '' && (url.length > TICKER_URL_MAX || !isHttpsUrl(url))) lineErrors.url = 'url';

    if (Object.keys(lineErrors).length > 0) errors[draft.key] = lineErrors;
    lines.push({ text, url: url === '' ? null : url });
  }

  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return { ok: true, lines };
}
