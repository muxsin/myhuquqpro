import { DEFAULT_LOCALE, PASSWORD_RESET_TTL_MINUTES } from '../config/constants.js';
import type { AppLocale } from '../config/constants.js';

export type RenderedEmail = {
  subject: string;
  text: string;
  html: string;
};

export type PasswordResetEmailInput = {
  locale: string;
  resetUrl: string;
  ttlMinutes?: number | undefined;
};

type ResetCopy = {
  subject: string;
  intro: string;
  cta: string;
  expiry: (minutes: number) => string;
  ignore: string;
};

const RESET_COPY: Record<AppLocale, ResetCopy> = {
  uz: {
    subject: 'MyHuquqPro — parolni tiklash',
    intro: 'MyHuquqPro hisobingiz uchun yangi parol belgilash maqsadida quyidagi havolani oching:',
    cta: 'Parolni tiklash',
    expiry: (minutes) => `Havola ${minutes} daqiqa amal qiladi.`,
    ignore: "Agar parolni tiklashni siz so'ramagan bo'lsangiz, ushbu xabarni e'tiborsiz qoldiring.",
  },
  ru: {
    subject: 'MyHuquqPro — сброс пароля',
    intro: 'Чтобы задать новый пароль для аккаунта MyHuquqPro, перейдите по следующей ссылке:',
    cta: 'Сбросить пароль',
    expiry: (minutes) => `Ссылка действует ${minutes} минут.`,
    ignore: 'Если вы не запрашивали сброс пароля, просто проигнорируйте это письмо.',
  },
  en: {
    subject: 'MyHuquqPro — password reset',
    intro: 'Open the link below to set a new password for your MyHuquqPro account:',
    cta: 'Reset password',
    expiry: (minutes) => `This link expires in ${minutes} minutes.`,
    ignore: 'If you did not request a password reset, you can safely ignore this email.',
  },
};

function resolveLocale(locale: string): AppLocale {
  return locale === 'uz' || locale === 'ru' || locale === 'en' ? locale : DEFAULT_LOCALE;
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function assertSafeHttpUrl(rawUrl: string): string {
  if (/[\r\n]/.test(rawUrl)) {
    throw new Error('Invalid reset URL');
  }
  const parsed = new URL(rawUrl);
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Reset URL must use http or https');
  }
  return parsed.toString();
}

export function renderPasswordResetEmail(input: PasswordResetEmailInput): RenderedEmail {
  const safeUrl = assertSafeHttpUrl(input.resetUrl);
  const ttlMinutes = input.ttlMinutes ?? PASSWORD_RESET_TTL_MINUTES;
  const copy = RESET_COPY[resolveLocale(input.locale)];
  const expiryNote = copy.expiry(ttlMinutes);
  const escapedUrl = escapeHtml(safeUrl);

  const text = [copy.intro, safeUrl, '', `${expiryNote} ${copy.ignore}`].join('\n');

  const html = [
    '<!doctype html>',
    '<html>',
    '<body style="font-family:sans-serif;line-height:1.5;color:#111827;max-width:560px;margin:0 auto;padding:24px;">',
    `<p>${escapeHtml(copy.intro)}</p>`,
    `<p><a href="${escapedUrl}" style="display:inline-block;padding:10px 18px;background:#1e3a8a;color:#ffffff;text-decoration:none;border-radius:6px;">${escapeHtml(copy.cta)}</a></p>`,
    `<p style="font-size:13px;color:#4b5563;word-break:break-all;">${escapedUrl}</p>`,
    `<p style="font-size:13px;color:#4b5563;">${escapeHtml(expiryNote)} ${escapeHtml(copy.ignore)}</p>`,
    '</body>',
    '</html>',
  ].join('');

  return { subject: copy.subject, text, html };
}
