import { eq } from 'drizzle-orm';
import { describe, expect, it, vi } from 'vitest';
import { insertUser } from '../../../tests/helpers/db-fixtures.js';
import { useTestDb } from '../../../tests/setup/db.js';
import { refreshTokens, users } from '../db/schema/accounts.js';
import { AppError } from '../http/app-error.js';
import {
  issueRefreshToken,
  revokeAllUserSessions,
  revokeRefreshFamilyByToken,
  rotateRefreshToken,
} from './refresh.js';
import { hashToken } from './tokens.js';

const t = useTestDb();

describe('refresh tokens (postgres)', () => {
  it('issues a hashed token and rotates it within the same family', async () => {
    const user = await insertUser(t.db, { email: 'a@example.uz', passwordHash: 'secret-hash' });
    const issuedAt = new Date('2026-01-01T00:00:00Z');
    const first = await issueRefreshToken(t.db, {
      userId: user.id,
      ttlDays: 30,
      ip: '127.0.0.1',
      userAgent: 'vitest',
      now: issuedAt,
    });

    expect(first.record.tokenHash).toBe(hashToken(first.token));
    expect(first.record.tokenHash).not.toBe(first.token);
    expect(first.record.revokedAt).toBeNull();

    const rotatedAt = new Date('2026-01-02T00:00:00Z');
    const second = await rotateRefreshToken(t.db, {
      token: first.token,
      ttlDays: 30,
      ip: '10.0.0.1',
      now: rotatedAt,
    });

    expect(second.token).not.toBe(first.token);
    expect(second.record.familyId).toBe(first.record.familyId);
    expect(second.record.id).not.toBe(first.record.id);
    expect(second.user.id).toBe(user.id);
    expect(second.user).not.toHaveProperty('passwordHash');

    const [oldRow] = await t.db
      .select()
      .from(refreshTokens)
      .where(eq(refreshTokens.id, first.record.id));
    expect(oldRow!.revokedAt).toEqual(rotatedAt);
    expect(oldRow!.replacedBy).toBe(second.record.id);
  });

  it('enforces exact expiration boundaries', async () => {
    const user = await insertUser(t.db);
    const issuedAt = new Date('2026-01-01T00:00:00Z');
    const first = await issueRefreshToken(t.db, { userId: user.id, ttlDays: 1, now: issuedAt });
    const expiresAt = first.record.expiresAt;

    const oneMsBefore = new Date(expiresAt.getTime() - 1);
    const rotated = await rotateRefreshToken(t.db, { token: first.token, now: oneMsBefore });
    expect(rotated.record.familyId).toBe(first.record.familyId);

    const exactExpiry = rotated.record.expiresAt;
    await expect(
      rotateRefreshToken(t.db, { token: rotated.token, now: exactExpiry }),
    ).rejects.toMatchObject({ code: 'UNAUTHORIZED', status: 401 });

    const [expiredRow] = await t.db
      .select()
      .from(refreshTokens)
      .where(eq(refreshTokens.id, rotated.record.id));
    expect(expiredRow!.revokedAt).toEqual(exactExpiry);
  });

  it('revokes the entire family in a committed tx when a revoked token is replayed', async () => {
    const user = await insertUser(t.db);
    const otherSession = await issueRefreshToken(t.db, { userId: user.id });
    const t1 = await issueRefreshToken(t.db, { userId: user.id });
    const t2 = await rotateRefreshToken(t.db, { token: t1.token });
    const onReuse = vi.fn();

    await expect(rotateRefreshToken(t.db, { token: t1.token, onReuse })).rejects.toMatchObject({
      code: 'UNAUTHORIZED',
      status: 401,
    });

    expect(onReuse).toHaveBeenCalledWith({
      userId: user.id,
      familyId: t1.record.familyId,
    });

    const familyRows = await t.db
      .select()
      .from(refreshTokens)
      .where(eq(refreshTokens.familyId, t1.record.familyId));
    expect(familyRows.every((row) => row.revokedAt !== null)).toBe(true);

    await expect(rotateRefreshToken(t.db, { token: t2.token })).rejects.toBeInstanceOf(AppError);

    const otherRotated = await rotateRefreshToken(t.db, { token: otherSession.token });
    expect(otherRotated.record.familyId).toBe(otherSession.record.familyId);
  });

  it('serializes concurrent double-submits and revokes the family on replay race', async () => {
    const user = await insertUser(t.db);
    const t1 = await issueRefreshToken(t.db, { userId: user.id });

    const [first, second] = await Promise.allSettled([
      rotateRefreshToken(t.db, { token: t1.token }),
      rotateRefreshToken(t.db, { token: t1.token }),
    ]);

    const fulfilled = [first, second].filter((r) => r.status === 'fulfilled');
    const rejected = [first, second].filter((r) => r.status === 'rejected');
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect(rejected[0]!.reason).toMatchObject({ code: 'UNAUTHORIZED', status: 401 });

    const winnerToken = fulfilled[0]!.value.token;
    await expect(rotateRefreshToken(t.db, { token: winnerToken })).rejects.toMatchObject({
      code: 'UNAUTHORIZED',
      status: 401,
    });
  });

  it('rejects rotation and revokes the family when the user is blocked or soft-deleted', async () => {
    const blockedUser = await insertUser(t.db);
    const blockedToken = await issueRefreshToken(t.db, { userId: blockedUser.id });
    await t.db.update(users).set({ blockedAt: new Date() }).where(eq(users.id, blockedUser.id));

    await expect(rotateRefreshToken(t.db, { token: blockedToken.token })).rejects.toMatchObject({
      code: 'UNAUTHORIZED',
    });
    const [blockedRow] = await t.db
      .select()
      .from(refreshTokens)
      .where(eq(refreshTokens.id, blockedToken.record.id));
    expect(blockedRow!.revokedAt).not.toBeNull();

    const deletedUser = await insertUser(t.db);
    const deletedToken = await issueRefreshToken(t.db, { userId: deletedUser.id });
    await t.db.update(users).set({ deletedAt: new Date() }).where(eq(users.id, deletedUser.id));

    await expect(rotateRefreshToken(t.db, { token: deletedToken.token })).rejects.toMatchObject({
      code: 'UNAUTHORIZED',
    });
  });

  it('rejects unknown tokens', async () => {
    await expect(rotateRefreshToken(t.db, { token: 'nonexistent-token' })).rejects.toMatchObject({
      code: 'UNAUTHORIZED',
    });
  });

  it('revokes a family on logout and revokes all user sessions on demand', async () => {
    const userA = await insertUser(t.db);
    const userB = await insertUser(t.db);
    const fam1 = await issueRefreshToken(t.db, { userId: userA.id });
    const fam2 = await issueRefreshToken(t.db, { userId: userA.id });
    const other = await issueRefreshToken(t.db, { userId: userB.id });

    await expect(revokeRefreshFamilyByToken(t.db, 'missing')).resolves.toBeNull();

    const revoked = await revokeRefreshFamilyByToken(t.db, fam1.token);
    expect(revoked).toEqual({ userId: userA.id, familyId: fam1.record.familyId });
    await expect(rotateRefreshToken(t.db, { token: fam1.token })).rejects.toMatchObject({
      code: 'UNAUTHORIZED',
    });

    const fam2Rotated = await rotateRefreshToken(t.db, { token: fam2.token });
    await revokeAllUserSessions(t.db, userA.id);
    await expect(rotateRefreshToken(t.db, { token: fam2Rotated.token })).rejects.toMatchObject({
      code: 'UNAUTHORIZED',
    });

    await expect(rotateRefreshToken(t.db, { token: other.token })).resolves.toMatchObject({
      user: { id: userB.id },
    });
  });
});
