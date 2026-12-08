import { YOUTUBE_ID_RE } from '../../core/config/constants.js';

const YOUTUBE_MAIN_HOSTS = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'youtube-nocookie.com',
  'www.youtube-nocookie.com',
]);

const YOUTUBE_SHORT_HOSTS = new Set(['youtu.be', 'www.youtu.be']);

function extractCandidateId(url: URL): string | null {
  const host = url.host;
  const parts = url.pathname.slice(1).split('/');

  if (YOUTUBE_SHORT_HOSTS.has(host)) {
    return parts.length === 1 ? (parts[0] ?? null) : null;
  }

  if (!YOUTUBE_MAIN_HOSTS.has(host)) {
    return null;
  }

  if (url.pathname === '/watch') {
    const vParams = url.searchParams.getAll('v');
    return vParams.length === 1 ? (vParams[0] ?? null) : null;
  }

  if (parts.length === 2 && (parts[0] === 'embed' || parts[0] === 'shorts')) {
    return parts[1] ?? null;
  }

  return null;
}

export function parseYoutubeId(input: string): string | null {
  const trimmed = input.trim();
  if (trimmed.length === 0) {
    return null;
  }

  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    return null;
  }

  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    return null;
  }

  if (url.username !== '' || url.password !== '') {
    return null;
  }

  const candidate = extractCandidateId(url);
  if (candidate === null || !YOUTUBE_ID_RE.test(candidate)) {
    return null;
  }

  return candidate;
}
