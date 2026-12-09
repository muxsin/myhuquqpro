import { describe, expect, it } from 'vitest';
import {
  AdminQuestionListResponseSchema,
  ImportQuestionsResponseSchema,
  buildAdminQuestionsPath,
} from './index';

const question = {
  id: 'q_1',
  topicId: 'civil',
  bank: 'practice',
  type: 'mcq',
  scenarioSetId: null,
  scenarioText: null,
  text: { uz: 'Savol' },
  options: [{ uz: 'a' }, { uz: 'b' }, { uz: 'c' }, { uz: 'd' }],
  correctIndex: 1,
  acceptedAnswers: null,
  displayAnswer: null,
  explanation: null,
  isActive: true,
  readOnly: false,
  createdAt: '2026-12-01T10:00:00.000Z',
  updatedAt: '2026-12-01T10:00:00.000Z',
};

describe('admin question contract', () => {
  it('parses a valid list and rejects an unknown bank', () => {
    expect(
      AdminQuestionListResponseSchema.safeParse({ items: [question], total: 1, page: 1, size: 20 })
        .success,
    ).toBe(true);
    expect(
      AdminQuestionListResponseSchema.safeParse({
        items: [{ ...question, bank: 'other' }],
        total: 1,
        page: 1,
        size: 20,
      }).success,
    ).toBe(false);
  });

  it('parses an import summary', () => {
    expect(
      ImportQuestionsResponseSchema.safeParse({
        create: 1,
        update: 0,
        unchanged: 2,
        errors: [{ index: 3, path: 'topicId', message: 'Topic does not exist' }],
        applied: false,
      }).success,
    ).toBe(true);
  });

  it('builds the list path and skips a short search', () => {
    expect(buildAdminQuestionsPath({ q: 'a', topic: 'civil', active: false })).toBe(
      '/admin/questions?topic=civil&active=false&page=1&size=20',
    );
  });
});
