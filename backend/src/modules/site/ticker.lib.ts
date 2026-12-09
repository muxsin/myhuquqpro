import { ADMIN_URL_MAX } from '../../core/config/admin-content.js';
import { DEFAULT_TICKER_LINES } from '../../core/config/site.js';
import { i18nTextSchema } from '../../core/db/types.js';
import type { TickerDto, TickerLineDto } from './ticker.schema.js';

export type SanitizeTickerUrlOptions = {
  allowHttp?: boolean | undefined;
};

export type NormalizeTickerOptions = {
  fallbackWhenEmpty?: boolean | undefined;
};

export function defaultTickerSetting(): TickerDto {
  return {
    lines: DEFAULT_TICKER_LINES.map((line) => ({
      text: { ...line.text },
      url: line.url,
    })),
  };
}

export function sanitizeTickerUrl(
  raw: string | null | undefined,
  options?: SanitizeTickerUrlOptions,
): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (trimmed.length === 0 || trimmed.length > ADMIN_URL_MAX) return null;

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }

  const allowedProtocol =
    parsed.protocol === 'https:' || (options?.allowHttp === true && parsed.protocol === 'http:');
  if (!allowedProtocol) return null;
  if (parsed.hostname.length === 0 || parsed.username !== '' || parsed.password !== '') {
    return null;
  }
  return trimmed;
}

export function parseTickerLine(raw: unknown): TickerLineDto | null {
  if (typeof raw === 'string') {
    const pipeIndex = raw.indexOf('|');
    if (pipeIndex === -1) {
      const text = raw.trim();
      return text.length > 0 ? { text: { uz: text }, url: null } : null;
    }
    const text = raw.slice(0, pipeIndex).trim();
    if (text.length === 0) return null;
    const rawUrl = raw.slice(pipeIndex + 1).trim();
    return {
      text: { uz: text },
      url: sanitizeTickerUrl(rawUrl, { allowHttp: true }),
    };
  }

  if (raw !== null && typeof raw === 'object' && !Array.isArray(raw)) {
    const candidate = raw as { text?: unknown; url?: unknown };
    const parsedText = i18nTextSchema.safeParse(candidate.text);
    if (!parsedText.success) return null;
    const rawUrl = typeof candidate.url === 'string' ? candidate.url : null;
    return {
      text: parsedText.data,
      url: sanitizeTickerUrl(rawUrl, { allowHttp: true }),
    };
  }

  return null;
}

export function normalizeTickerSetting(raw: unknown, options?: NormalizeTickerOptions): TickerDto {
  if (raw === undefined) {
    return defaultTickerSetting();
  }

  const fallbackWhenEmpty = options?.fallbackWhenEmpty ?? true;
  if (raw === null || typeof raw !== 'object' || !('lines' in raw)) {
    return fallbackWhenEmpty ? defaultTickerSetting() : { lines: [] };
  }

  const rawLines = raw.lines;
  if (!Array.isArray(rawLines)) {
    return fallbackWhenEmpty ? defaultTickerSetting() : { lines: [] };
  }

  const lines = rawLines.flatMap((item) => {
    const parsed = parseTickerLine(item);
    return parsed ? [parsed] : [];
  });

  if (lines.length === 0 && fallbackWhenEmpty) {
    return defaultTickerSetting();
  }

  return { lines };
}
