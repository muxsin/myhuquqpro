import { describe, expect, it } from 'vitest';
import { AdminLectureListResponseSchema, AdminLectureSchema } from './index';

const item = {
  id: '3f0c6a52-5f4e-4d4e-9a3b-0c2b3f1d6a11',
  topicId: 'civil',
  position: 1,
  heading: { uz: 'Kirish' },
};

describe('admin lecture contract', () => {
  it('parses a list item and a full lecture', () => {
    expect(
      AdminLectureListResponseSchema.safeParse({ items: [item], total: 1, page: 1, size: 50 })
        .success,
    ).toBe(true);
    expect(AdminLectureSchema.safeParse({ ...item, body: { uz: 'Matn' } }).success).toBe(true);
  });

  it('rejects a lecture without a body', () => {
    expect(AdminLectureSchema.safeParse(item).success).toBe(false);
  });
});
