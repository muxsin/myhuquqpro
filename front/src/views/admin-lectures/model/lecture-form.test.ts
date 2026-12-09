import { describe, expect, it } from 'vitest';
import { buildLectureInput, emptyLectureDraft, moveId } from './lecture-form';

describe('lecture form', () => {
  it('requires the uz heading and body', () => {
    const result = buildLectureInput(emptyLectureDraft());
    expect(result).toEqual({ ok: false, errors: { heading: true, body: true } });
  });

  it('builds the payload', () => {
    const draft = {
      heading: { uz: 'Kirish', ru: '', en: '' },
      body: { uz: '# Matn', ru: '', en: 'Text' },
    };
    expect(buildLectureInput(draft)).toEqual({
      ok: true,
      value: { heading: { uz: 'Kirish' }, body: { uz: '# Matn', en: 'Text' } },
    });
  });

  it('moves an id up or down and ignores the edges', () => {
    expect(moveId(['a', 'b', 'c'], 1, -1)).toEqual(['b', 'a', 'c']);
    expect(moveId(['a', 'b', 'c'], 1, 1)).toEqual(['a', 'c', 'b']);
    expect(moveId(['a', 'b', 'c'], 0, -1)).toEqual(['a', 'b', 'c']);
  });
});
