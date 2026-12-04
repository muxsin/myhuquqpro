import { describe, expect, it } from 'vitest';
import { renderPasswordResetEmail } from './templates.js';

describe('renderPasswordResetEmail', () => {
  const resetUrl = 'https://myhuquqpro.uz/parol-tiklash?token=abc_123&lang=uz';

  it.each([
    { locale: 'uz', textMatch: '30 daqiqa', cta: 'Parolni tiklash' },
    { locale: 'ru', textMatch: '30 минут', cta: 'Сбросить пароль' },
    { locale: 'en', textMatch: '30 minutes', cta: 'Reset password' },
  ])('renders plain text and minimal no-image HTML in $locale', ({ locale, textMatch, cta }) => {
    const email = renderPasswordResetEmail({ locale, resetUrl });
    expect(email.subject).toContain('MyHuquqPro');
    expect(email.text).toContain(resetUrl);
    expect(email.text).toContain(textMatch);
    expect(email.html).toContain(cta);
    expect(email.html).toContain(textMatch);
    expect(email.html).not.toMatch(/<img\b/i);
    if (locale === 'uz') {
      expect(email.text).toContain('soʻramagan boʻlsangiz, ushbu xabarni eʼtiborsiz qoldiring.');
      expect(email.text).not.toContain("'");
      expect(email.html).not.toContain("'");
    }
  });

  it('falls back to uz for unsupported locales and supports custom ttlMinutes', () => {
    const email = renderPasswordResetEmail({ locale: 'fr', resetUrl, ttlMinutes: 15 });
    expect(email.text).toContain('15 daqiqa');
  });

  it('escapes HTML entities and encodes special URL characters in the reset URL', () => {
    const crafted = 'https://myhuquqpro.uz/reset?token=a&x="><script>alert(1)</script>';
    const email = renderPasswordResetEmail({ locale: 'en', resetUrl: crafted });
    expect(email.html).not.toContain('<script>');
    expect(email.html).toContain('token=a&amp;x=%22%3E%3Cscript%3E');
  });

  it('rejects non-http protocols and header newlines in resetUrl', () => {
    expect(() =>
      renderPasswordResetEmail({ locale: 'uz', resetUrl: 'javascript:alert(1)' }),
    ).toThrow();
    expect(() =>
      renderPasswordResetEmail({ locale: 'uz', resetUrl: 'https://myhuquqpro.uz/a\r\nb' }),
    ).toThrow();
  });
});
