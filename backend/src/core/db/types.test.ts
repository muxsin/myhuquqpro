import { describe, expect, it } from 'vitest';
import { I18N_OPTIONS_COUNT, i18nOptionsSchema, i18nTextSchema } from './types.js';

describe('i18nTextSchema', () => {
  it('accepts uz only', () => {
    expect(i18nTextSchema.parse({ uz: 'Salom' })).toEqual({ uz: 'Salom' });
  });

  it('accepts uz, ru and en', () => {
    const value = { uz: 'Salom', ru: 'Привет', en: 'Hello' };
    expect(i18nTextSchema.parse(value)).toEqual(value);
  });

  it('rejects a missing uz', () => {
    expect(i18nTextSchema.safeParse({ ru: 'Привет', en: 'Hello' }).success).toBe(false);
    expect(i18nTextSchema.safeParse({}).success).toBe(false);
  });

  it('rejects an empty or blank uz', () => {
    expect(i18nTextSchema.safeParse({ uz: '' }).success).toBe(false);
    expect(i18nTextSchema.safeParse({ uz: '   ' }).success).toBe(false);
  });

  it('rejects non-string locales and strips unknown locales', () => {
    expect(i18nTextSchema.safeParse({ uz: 'a', ru: 1 }).success).toBe(false);
    expect(i18nTextSchema.parse({ uz: 'a', de: 'b' })).toEqual({ uz: 'a' });
  });
});

describe('i18nOptionsSchema', () => {
  const option = { uz: 'a' };

  it('requires exactly four options', () => {
    expect(i18nOptionsSchema.safeParse(Array(I18N_OPTIONS_COUNT).fill(option)).success).toBe(true);
    expect(i18nOptionsSchema.safeParse([option, option, option]).success).toBe(false);
    expect(i18nOptionsSchema.safeParse(Array(5).fill(option)).success).toBe(false);
  });

  it('rejects an option without uz', () => {
    expect(i18nOptionsSchema.safeParse([option, option, option, { ru: 'x' }]).success).toBe(false);
  });
});
