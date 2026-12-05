import { describe, expect, it } from 'vitest';
import enMessages from './messages/en.json';
import ruMessages from './messages/ru.json';
import uzMessages from './messages/uz.json';
import { LOCALES, routing } from './routing';

function collectKeys(obj: Record<string, unknown>, prefix = ''): string[] {
  return Object.entries(obj)
    .flatMap(([key, value]) => {
      const path = prefix ? `${prefix}.${key}` : key;
      if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
        return collectKeys(value as Record<string, unknown>, path);
      }
      return [path];
    })
    .sort();
}

describe('i18n messages and routing', () => {
  it('defines uz as defaultLocale with as-needed prefix for uz, ru, en', () => {
    expect(LOCALES).toEqual(['uz', 'ru', 'en']);
    expect(routing.defaultLocale).toBe('uz');
    expect(routing.localePrefix).toBe('as-needed');
  });

  it('keeps identical message keys across uz, ru, and en', () => {
    const uzKeys = collectKeys(uzMessages);
    const ruKeys = collectKeys(ruMessages);
    const enKeys = collectKeys(enMessages);

    expect(uzKeys.length).toBeGreaterThan(0);
    expect(ruKeys).toEqual(uzKeys);
    expect(enKeys).toEqual(uzKeys);
  });

  it('never contains legacy demo promo codes HUQUQ2026, PRO2026, or uppercase SERTIFIKAT', () => {
    function collectValues(obj: Record<string, unknown>): string[] {
      return Object.values(obj).flatMap((value) => {
        if (typeof value === 'string') {
          return [value];
        }
        if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
          return collectValues(value as Record<string, unknown>);
        }
        return [];
      });
    }

    for (const bundle of [uzMessages, ruMessages, enMessages]) {
      for (const text of collectValues(bundle)) {
        expect(text).not.toContain('HUQUQ2026');
        expect(text).not.toContain('PRO2026');
        expect(text).not.toContain('SERTIFIKAT');
      }
    }
  });
});
