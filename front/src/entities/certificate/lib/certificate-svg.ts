import type { AppLocale } from '@/shared/i18n';
import { formatShortDate, pickI18nText } from '@/shared/lib';
import type { CertificateRenderData } from '../model/schemas';
import { GEOLOGICA_FONT_FACE_CSS } from './geologica-fonts';

export const CERTIFICATE_SVG_WIDTH = 1200;
export const CERTIFICATE_SVG_HEIGHT = 850;

const TOKEN_FALLBACKS = {
  canvas: 'rgb(247, 251, 248)',
  card: 'rgb(255, 255, 255)',
  foreground: 'rgb(16, 32, 63)',
  mutedForeground: 'rgb(86, 101, 127)',
  border: 'rgb(225, 236, 229)',
  primary: 'rgb(30, 58, 138)',
  primarySoft: 'rgb(238, 242, 251)',
  accent: 'rgb(22, 163, 74)',
  accentSoft: 'rgb(220, 252, 231)',
  accentSoftForeground: 'rgb(22, 101, 52)',
} as const;

export type CertificateSvgLabels = Readonly<{
  title?: string | undefined;
  subtitle?: string | undefined;
  holderLabel?: string | undefined;
  topicLabel?: string | undefined;
  scoreLabel?: string | undefined;
  dateLabel?: string | undefined;
  codeLabel?: string | undefined;
  verifyLabel?: string | undefined;
}>;

export type BuildCertificateSvgOptions = Readonly<{
  locale?: AppLocale | string | undefined;
  labels?: CertificateSvgLabels | undefined;
}>;

export function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function readCssToken(name: string, fallback: string): string {
  if (typeof document === 'undefined' || typeof getComputedStyle !== 'function') {
    return fallback;
  }
  const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return value.length > 0 ? value : fallback;
}

function resolvePalette() {
  return {
    canvas: readCssToken('--canvas', TOKEN_FALLBACKS.canvas),
    card: readCssToken('--card', TOKEN_FALLBACKS.card),
    foreground: readCssToken('--foreground', TOKEN_FALLBACKS.foreground),
    mutedForeground: readCssToken('--muted-foreground', TOKEN_FALLBACKS.mutedForeground),
    border: readCssToken('--border', TOKEN_FALLBACKS.border),
    primary: readCssToken('--primary', TOKEN_FALLBACKS.primary),
    primarySoft: readCssToken('--primary-soft', TOKEN_FALLBACKS.primarySoft),
    accent: readCssToken('--accent', TOKEN_FALLBACKS.accent),
    accentSoft: readCssToken('--accent-soft', TOKEN_FALLBACKS.accentSoft),
    accentSoftForeground: readCssToken(
      '--accent-soft-foreground',
      TOKEN_FALLBACKS.accentSoftForeground,
    ),
  };
}

function wrapText(text: string, maxCharsPerLine: number, maxLines: number): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) {
    return [''];
  }

  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current.length === 0 ? word : `${current} ${word}`;
    if (candidate.length <= maxCharsPerLine) {
      current = candidate;
      continue;
    }

    if (current.length > 0) {
      lines.push(current);
      current = word;
    } else {
      lines.push(word.slice(0, maxCharsPerLine));
      current = word.slice(maxCharsPerLine);
    }

    if (lines.length >= maxLines) {
      return lines.slice(0, maxLines);
    }
  }

  if (current.length > 0 && lines.length < maxLines) {
    lines.push(current);
  }

  return lines;
}

function resolveHolderFontSize(holderName: string): number {
  const len = holderName.trim().length;
  if (len > 44) return 28;
  if (len > 32) return 34;
  return 42;
}

export function buildCertificateSvg(
  certificate: CertificateRenderData,
  options: BuildCertificateSvgOptions = {},
): string {
  const locale = options.locale ?? 'uz';
  const palette = resolvePalette();

  const title = options.labels?.title ?? 'Sertifikat';
  const subtitle = options.labels?.subtitle ?? 'MyHuquqPro.uz oʻquv kursi';
  const holderLabel = options.labels?.holderLabel ?? 'Kurs tinglovchisi';
  const topicLabel = options.labels?.topicLabel ?? 'Mavzu';
  const scoreLabel = options.labels?.scoreLabel ?? 'Natija';
  const dateLabel = options.labels?.dateLabel ?? 'Berilgan sana';
  const codeLabel = options.labels?.codeLabel ?? 'Sertifikat kodi';
  const verifyLabel = options.labels?.verifyLabel ?? 'Tekshirish';

  const topicTitle = pickI18nText(certificate.topicName, locale);
  const topicLines = wrapText(topicTitle, 52, 2);
  const holderName = certificate.holderName.trim();
  const holderFontSize = resolveHolderFontSize(holderName);
  const issuedDate = formatShortDate(certificate.issuedAt) || certificate.issuedAt;
  const verifyUrl = `myhuquqpro.uz/sertifikat/${certificate.publicCode}`;
  const scoreBadgeText = `${certificate.percent}% · ${certificate.grade}`;

  const topicTspans = topicLines
    .map((line, idx) => `<tspan x="108" dy="${idx === 0 ? '0' : '38'}">${escapeXml(line)}</tspan>`)
    .join('');

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${CERTIFICATE_SVG_WIDTH} ${CERTIFICATE_SVG_HEIGHT}" width="${CERTIFICATE_SVG_WIDTH}" height="${CERTIFICATE_SVG_HEIGHT}">`,
    `<defs><style>${GEOLOGICA_FONT_FACE_CSS}</style></defs>`,
    `<rect x="0" y="0" width="${CERTIFICATE_SVG_WIDTH}" height="${CERTIFICATE_SVG_HEIGHT}" fill="${escapeXml(palette.canvas)}" />`,
    `<rect x="44" y="44" width="1112" height="762" rx="20" fill="${escapeXml(palette.card)}" stroke="${escapeXml(palette.border)}" stroke-width="2" />`,
    `<rect x="64" y="64" width="1072" height="722" rx="14" fill="none" stroke="${escapeXml(palette.primarySoft)}" stroke-width="2" />`,
    `<rect x="64" y="64" width="1072" height="10" rx="5" fill="${escapeXml(palette.primary)}" />`,
    `<text x="108" y="138" font-family="Geologica, sans-serif" font-size="28" font-weight="600" fill="${escapeXml(palette.primary)}">MyHuquq<tspan fill="${escapeXml(palette.accent)}">Pro</tspan></text>`,
    `<text x="108" y="170" font-family="Geologica, sans-serif" font-size="18" font-weight="400" fill="${escapeXml(palette.mutedForeground)}">${escapeXml(subtitle)}</text>`,
    `<rect x="916" y="112" width="176" height="46" rx="23" fill="${escapeXml(palette.accentSoft)}" />`,
    `<text x="1004" y="142" text-anchor="middle" font-family="Geologica, sans-serif" font-size="20" font-weight="600" fill="${escapeXml(palette.accentSoftForeground)}">${escapeXml(scoreBadgeText)}</text>`,
    `<line x1="108" y1="208" x2="1092" y2="208" stroke="${escapeXml(palette.border)}" stroke-width="1.5" />`,
    `<text x="108" y="294" font-family="Geologica, sans-serif" font-size="56" font-weight="600" fill="${escapeXml(palette.foreground)}">${escapeXml(title)}</text>`,
    `<text x="108" y="366" font-family="Geologica, sans-serif" font-size="16" font-weight="600" fill="${escapeXml(palette.mutedForeground)}">${escapeXml(holderLabel)}</text>`,
    `<text x="108" y="418" font-family="Geologica, sans-serif" font-size="${holderFontSize}" font-weight="600" fill="${escapeXml(palette.foreground)}">${escapeXml(holderName)}</text>`,
    `<line x1="108" y1="444" x2="1092" y2="444" stroke="${escapeXml(palette.primarySoft)}" stroke-width="2" />`,
    `<text x="108" y="494" font-family="Geologica, sans-serif" font-size="16" font-weight="600" fill="${escapeXml(palette.mutedForeground)}">${escapeXml(topicLabel)}</text>`,
    `<text x="108" y="534" font-family="Geologica, sans-serif" font-size="28" font-weight="600" fill="${escapeXml(palette.primary)}">${topicTspans}</text>`,
    `<line x1="108" y1="636" x2="1092" y2="636" stroke="${escapeXml(palette.border)}" stroke-width="1.5" />`,
    `<text x="108" y="684" font-family="Geologica, sans-serif" font-size="14" font-weight="600" fill="${escapeXml(palette.mutedForeground)}">${escapeXml(scoreLabel)}</text>`,
    `<text x="108" y="714" font-family="Geologica, sans-serif" font-size="22" font-weight="600" fill="${escapeXml(palette.foreground)}">${escapeXml(`${certificate.percent}% (${certificate.grade})`)}</text>`,
    `<text x="348" y="684" font-family="Geologica, sans-serif" font-size="14" font-weight="600" fill="${escapeXml(palette.mutedForeground)}">${escapeXml(dateLabel)}</text>`,
    `<text x="348" y="714" font-family="Geologica, sans-serif" font-size="22" font-weight="600" fill="${escapeXml(palette.foreground)}">${escapeXml(issuedDate)}</text>`,
    `<text x="612" y="684" font-family="Geologica, sans-serif" font-size="14" font-weight="600" fill="${escapeXml(palette.mutedForeground)}">${escapeXml(codeLabel)}</text>`,
    `<text x="612" y="714" font-family="Geologica, sans-serif" font-size="22" font-weight="600" fill="${escapeXml(palette.primary)}">${escapeXml(certificate.publicCode)}</text>`,
    `<text x="612" y="746" font-family="Geologica, sans-serif" font-size="15" font-weight="400" fill="${escapeXml(palette.mutedForeground)}">${escapeXml(verifyLabel)}: ${escapeXml(verifyUrl)}</text>`,
    `</svg>`,
  ].join('');
}
