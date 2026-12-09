import { describe, expect, it } from 'vitest';
import { buildQuestionInput, emptyQuestionDraft, parseAcceptedAnswers } from './question-form';

const filled = () => {
  const draft = emptyQuestionDraft('civil');
  draft.text.uz = 'Savol';
  draft.options.forEach((option, index) => {
    option.uz = `Variant ${index}`;
  });
  return draft;
};

describe('buildQuestionInput', () => {
  it('builds an mcq payload with null open fields', () => {
    const draft = { ...filled(), correctIndex: 2 };
    const result = buildQuestionInput(draft, true);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value).toMatchObject({
        type: 'mcq',
        correctIndex: 2,
        acceptedAnswers: null,
        displayAnswer: null,
        scenarioSetId: null,
      });
      expect(result.value.options).toHaveLength(4);
      expect(result.value).not.toHaveProperty('id');
    }
  });

  it('flags a missing option', () => {
    const draft = filled();
    draft.options[3] = { uz: '', ru: '', en: '' };
    expect(buildQuestionInput(draft, true)).toEqual({ ok: false, errors: { options: true } });
  });

  it('builds an open payload from lines and drops mcq fields', () => {
    const draft = { ...filled(), type: 'open' as const, acceptedAnswers: ' 3 oy \n\n uch oy ' };
    const result = buildQuestionInput(draft, false);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value).toMatchObject({
        options: null,
        correctIndex: null,
        acceptedAnswers: ['3 oy', 'uch oy'],
        displayAnswer: null,
      });
    }
  });

  it('requires accepted answers for open questions', () => {
    const draft = { ...filled(), type: 'open' as const };
    expect(buildQuestionInput(draft, true)).toEqual({
      ok: false,
      errors: { acceptedAnswers: true },
    });
  });

  it('requires scenario fields for cert_y2 only', () => {
    const draft = { ...filled(), bank: 'cert_y2' as const };
    expect(buildQuestionInput(draft, true)).toEqual({
      ok: false,
      errors: { scenarioSetId: true, scenarioText: true },
    });
  });

  it('rejects reserved and malformed ids on create', () => {
    expect(buildQuestionInput({ ...filled(), id: 'le_1' }, true).ok).toBe(false);
    expect(buildQuestionInput({ ...filled(), id: 'bad id' }, true).ok).toBe(false);
    expect(buildQuestionInput({ ...filled(), id: 'q-1' }, true).ok).toBe(true);
  });

  it('splits accepted answers by line', () => {
    expect(parseAcceptedAnswers('a\n b \n\n')).toEqual(['a', 'b']);
  });
});
