import { describe, expect, it } from 'vitest';
import { buildTopicInput, emptyTopicDraft } from './topic-form';

describe('buildTopicInput', () => {
  it('flags every missing field on an empty draft', () => {
    const result = buildTopicInput(emptyTopicDraft(1), true);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(Object.keys(result.errors).sort()).toEqual(['description', 'icon', 'id', 'name']);
    }
  });

  it('builds a payload and drops empty locales', () => {
    const draft = {
      ...emptyTopicDraft(2),
      id: 'civil_law',
      icon: 'scale',
      name: { uz: 'Fuqarolik', ru: '', en: '' },
      description: { uz: 'Asoslar', ru: '', en: '' },
    };
    const result = buildTopicInput(draft, true);
    expect(result).toEqual({
      ok: true,
      value: {
        id: 'civil_law',
        sort: 2,
        icon: 'scale',
        name: { uz: 'Fuqarolik' },
        description: { uz: 'Asoslar' },
      },
    });
  });
});
