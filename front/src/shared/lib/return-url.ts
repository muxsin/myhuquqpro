import { LOCALES } from '@/shared/i18n';

const LOCALE_PREFIX_RE = new RegExp(`^/(?:${LOCALES.join('|')})(?=/|$)`);
const CONTROL_CHAR_RE = /[\u0000-\u001F\u007F]/;

export function resolveSafeNextPath(next: string | null | undefined, fallback: string): string {
  if (typeof next !== 'string') {
    return fallback;
  }

  const trimmed = next.trim();
  if (!trimmed || !trimmed.startsWith('/') || trimmed.startsWith('//')) {
    return fallback;
  }
  if (trimmed.includes('\\') || CONTROL_CHAR_RE.test(trimmed)) {
    return fallback;
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed, 'http://localhost');
  } catch {
    return fallback;
  }

  if (parsed.origin !== 'http://localhost') {
    return fallback;
  }

  const strippedPathname = parsed.pathname.replace(LOCALE_PREFIX_RE, '') || '/';
  if (!strippedPathname.startsWith('/') || strippedPathname.startsWith('//')) {
    return fallback;
  }

  const candidate = `${strippedPathname}${parsed.search}${parsed.hash}`;
  try {
    const reparsed = new URL(candidate, 'http://localhost');
    if (reparsed.origin !== 'http://localhost') {
      return fallback;
    }
  } catch {
    return fallback;
  }

  return candidate;
}
