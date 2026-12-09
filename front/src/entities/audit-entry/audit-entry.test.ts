import { describe, expect, it } from 'vitest';
import { buildAuditLogPath } from './api/audit-api';
import { AuditLogResponseSchema } from './model/schemas';

const entry = {
  id: '1',
  actorId: null,
  actorName: null,
  action: 'article.publish',
  entity: 'article',
  entityId: 'abc',
  before: { status: 'draft' },
  after: { status: 'published' },
  ip: '127.0.0.1',
  createdAt: '2026-12-01T10:00:00.000Z',
};

describe('audit entry schema', () => {
  it('parses a valid page', () => {
    const parsed = AuditLogResponseSchema.parse({ items: [entry], nextCursor: null });
    expect(parsed.items[0]?.after).toEqual({ status: 'published' });
  });

  it('rejects a malformed entry', () => {
    expect(
      AuditLogResponseSchema.safeParse({ items: [{ ...entry, action: '' }], nextCursor: null })
        .success,
    ).toBe(false);
  });
});

describe('buildAuditLogPath', () => {
  it('includes only set filters and the cursor', () => {
    const path = buildAuditLogPath({ entity: 'article', from: '2026-12-01' }, 'c1');
    const query = new URLSearchParams(path.split('?')[1]);
    expect(query.get('entity')).toBe('article');
    expect(query.get('from')).toBe('2026-11-30T19:00:00.000Z');
    expect(query.get('cursor')).toBe('c1');
    expect(query.has('action')).toBe(false);
  });
});
