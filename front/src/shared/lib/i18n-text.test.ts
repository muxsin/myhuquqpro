import { Award, GraduationCap, Scale } from 'lucide-react';
import { describe, expect, it } from 'vitest';
import { getRankIcon, RANK_ICON_KEYS, RANK_ICON_MAP, RANK_KEYS } from '@/shared/config';
import { formatThinSpace, pickI18nText } from './i18n-text';
import { I18nTextSchema } from './i18n-text-schema';

describe('shared/lib/i18n-text & shared/config/ranks', () => {
  it('picks localized text with uz fallback', () => {
    const text = I18nTextSchema.parse({ uz: 'Konstitutsiya', ru: 'Конституция' });
    expect(pickI18nText(text, 'uz')).toBe('Konstitutsiya');
    expect(pickI18nText(text, 'ru')).toBe('Конституция');
    expect(pickI18nText(text, 'en')).toBe('Konstitutsiya');
    expect(pickI18nText(text, 'fr')).toBe('Konstitutsiya');
  });

  it('formats integers with thin-space thousands', () => {
    expect(formatThinSpace(0)).toBe('0');
    expect(formatThinSpace(999)).toBe('999');
    expect(formatThinSpace(1240)).toBe('1\u2009240');
    expect(formatThinSpace(1234567.89)).toBe('1\u2009234\u2009567');
    expect(formatThinSpace(-5000)).toBe('-5\u2009000');
    expect(formatThinSpace(Number.NaN)).toBe('0');
  });

  it('maps all 12 rank icon keys to lucide-react icons with safe fallback', () => {
    expect(RANK_KEYS).toHaveLength(12);
    expect(RANK_ICON_KEYS).toHaveLength(12);
    for (const key of RANK_ICON_KEYS) {
      expect(RANK_ICON_MAP[key]).toBeDefined();
    }
    expect(getRankIcon('scale')).toBe(Scale);
    expect(getRankIcon('award')).toBe(Award);
    expect(getRankIcon('unknown-key')).toBe(GraduationCap);
  });
});
