import { describe, expect, it } from 'vitest';
import { getSafeHttpUrl } from '../lib/safe-url';
import { TickerResponseSchema } from './schemas';

describe('entities/site schemas', () => {
  it('allows only http and https URLs in getSafeHttpUrl', () => {
    expect(getSafeHttpUrl('https://lex.uz')).toBe('https://lex.uz/');
    expect(getSafeHttpUrl('http://example.com/path?a=1')).toBe('http://example.com/path?a=1');
    expect(getSafeHttpUrl('  https://t.me/Nodirbek_Jalilov  ')).toBe(
      'https://t.me/Nodirbek_Jalilov',
    );
    expect(getSafeHttpUrl('HTTPS://regulation.gov.uz/doc')).toBe('https://regulation.gov.uz/doc');

    expect(getSafeHttpUrl(null)).toBeNull();
    expect(getSafeHttpUrl(undefined)).toBeNull();
    expect(getSafeHttpUrl('')).toBeNull();
    expect(getSafeHttpUrl('   ')).toBeNull();
    expect(getSafeHttpUrl('javascript:alert(1)')).toBeNull();
    expect(getSafeHttpUrl('JAVASCRIPT:alert(1)')).toBeNull();
    expect(getSafeHttpUrl('data:text/html,<script>alert(1)</script>')).toBeNull();
    expect(getSafeHttpUrl('vbscript:msgbox(1)')).toBeNull();
    expect(getSafeHttpUrl('file:///etc/passwd')).toBeNull();
    expect(getSafeHttpUrl('ftp://example.com')).toBeNull();
    expect(getSafeHttpUrl('t.me/Nodirbek_Jalilov')).toBeNull();
    expect(getSafeHttpUrl('/testlar')).toBeNull();
    expect(getSafeHttpUrl('//evil.example/path')).toBeNull();
  });

  it('parses valid ticker payload and normalizes missing url to null', () => {
    const parsed = TickerResponseSchema.parse({
      lines: [
        { text: { uz: 'Yangilik', ru: 'Новость', en: 'News' }, url: 'https://lex.uz' },
        { text: { uz: 'Matn' } },
      ],
    });

    expect(parsed.lines).toEqual([
      { text: { uz: 'Yangilik', ru: 'Новость', en: 'News' }, url: 'https://lex.uz' },
      { text: { uz: 'Matn' }, url: null },
    ]);
  });

  it('rejects malformed ticker payload', () => {
    expect(() =>
      TickerResponseSchema.parse({
        lines: [{ text: { uz: '' }, url: null }],
      }),
    ).toThrow();
  });
});
