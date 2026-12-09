import { describe, expect, it } from 'vitest';
import { buildPayload, draftFromSource, serverFieldErrors } from './draft';
import type { ContentField } from './types';

const FIELDS: readonly ContentField[] = [
  { name: 'title', kind: 'i18n', maxLength: 10 },
  { name: 'topicId', kind: 'text', nullable: true },
  { name: 'priceUzs', kind: 'number', min: 0, max: 1000 },
  { name: 'isActive', kind: 'checkbox' },
];

describe('content draft', () => {
  it('omits empty optional locales and nulls empty nullable text', () => {
    const draft = draftFromSource(FIELDS, {
      title: { uz: 'Salom', ru: '' },
      priceUzs: 500,
      isActive: false,
    });
    expect(buildPayload(FIELDS, draft)).toEqual({
      ok: true,
      payload: { title: { uz: 'Salom' }, topicId: null, priceUzs: 500, isActive: false },
    });
  });

  it('reports required, length and number errors per draft key', () => {
    const draft = draftFromSource(FIELDS, { title: { ru: 'x'.repeat(11) }, priceUzs: 5000 });
    expect(buildPayload(FIELDS, draft)).toEqual({
      ok: false,
      errors: { 'title.uz': 'required', 'title.ru': 'tooLong', priceUzs: 'number' },
    });
  });

  it('maps server detail paths onto draft keys', () => {
    expect(
      serverFieldErrors([{ path: 'title' }, { path: 'priceUzs' }, { path: 'other' }], FIELDS),
    ).toEqual({ 'title.uz': 'invalid', priceUzs: 'invalid' });
    expect(serverFieldErrors('nope', FIELDS)).toEqual({});
  });
});
