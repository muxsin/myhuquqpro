import { describe, expect, it } from 'vitest';
import { AdminUserListResponseSchema, buildAdminUsersPath } from './index';

describe('admin user contract', () => {
  it('parses a valid list and rejects a malformed one', () => {
    const user = {
      id: 'u-1',
      name: 'Aziza',
      email: null,
      role: 'user',
      isOwner: false,
      coins: 0,
      proUntil: null,
      status: 'active',
      blockedAt: null,
      createdAt: '2026-12-01T10:00:00.000Z',
    };
    expect(
      AdminUserListResponseSchema.safeParse({ items: [user], total: 1, page: 1, size: 20 }).success,
    ).toBe(true);
    expect(
      AdminUserListResponseSchema.safeParse({
        items: [{ ...user, status: 'gone' }],
        total: 1,
        page: 1,
        size: 20,
      }).success,
    ).toBe(false);
  });

  it('skips a too-short search term', () => {
    expect(buildAdminUsersPath({ q: 'a', page: 2 })).toBe('/admin/users?page=2&size=20');
    expect(buildAdminUsersPath({ q: 'az', role: 'admin' })).toContain('q=az&role=admin');
  });
});
