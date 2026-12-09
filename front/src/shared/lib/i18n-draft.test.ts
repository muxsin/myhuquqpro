import { describe, expect, it } from 'vitest';
import { emptyLocaleDraft, isLocaleDraftEmpty, toI18nInput, toLocaleDraft } from './i18n-draft';

describe('i18n draft', () => {
  it('drops empty locales and trims', () => {
    expect(toI18nInput({ uz: ' Salom ', ru: '  ', en: 'Hi' })).toEqual({ uz: 'Salom', en: 'Hi' });
  });

  it('round-trips missing locales to empty strings', () => {
    expect(toLocaleDraft({ uz: 'a' })).toEqual({ uz: 'a', ru: '', en: '' });
    expect(toLocaleDraft(null)).toEqual(emptyLocaleDraft());
  });

  it('detects an empty draft', () => {
    expect(isLocaleDraftEmpty(emptyLocaleDraft())).toBe(true);
    expect(isLocaleDraftEmpty({ uz: '', ru: 'x', en: '' })).toBe(false);
  });
});
