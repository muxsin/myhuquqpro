import { describe, expect, it } from 'vitest';
import { AdminProCodeSchema, CreatedProCodeSchema } from './index';

const item = {
  id: 'c-1',
  codeHint: 'K7M2',
  durationDays: 30,
  maxUses: 1,
  usesCount: 0,
  expiresAt: null,
  note: null,
  state: 'active',
  createdAt: '2026-12-01T10:00:00.000Z',
  revokedAt: null,
};

describe('pro code contract', () => {
  it('parses a code and a created code with the plain value', () => {
    expect(AdminProCodeSchema.safeParse(item).success).toBe(true);
    expect(CreatedProCodeSchema.safeParse({ ...item, code: 'ABCD-EFGH-JKLM' }).success).toBe(true);
    expect(CreatedProCodeSchema.safeParse(item).success).toBe(false);
  });

  it('rejects an unknown state', () => {
    expect(AdminProCodeSchema.safeParse({ ...item, state: 'lost' }).success).toBe(false);
  });
});
