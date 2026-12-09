import { describe, expect, it } from 'vitest';
import { AdminTopicListResponseSchema } from './index';

describe('admin topic contract', () => {
  it('parses a valid list and rejects a malformed one', () => {
    const topic = {
      id: 'civil',
      sort: 1,
      icon: 'scale',
      name: { uz: 'Fuqarolik huquqi' },
      description: { uz: 'Asoslar' },
      questionCount: 12,
      lectureCount: 3,
    };
    expect(AdminTopicListResponseSchema.safeParse({ items: [topic] }).success).toBe(true);
    expect(
      AdminTopicListResponseSchema.safeParse({ items: [{ ...topic, questionCount: -1 }] }).success,
    ).toBe(false);
  });
});
