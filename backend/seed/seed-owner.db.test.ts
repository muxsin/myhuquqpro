import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { verifyPassword } from '../src/core/auth/password.js';
import { issueRefreshToken } from '../src/core/auth/refresh.js';
import { SEEDED_ADMIN_EMAIL } from '../src/core/config/constants.js';
import { passwordResets, refreshTokens, users } from '../src/core/db/schema/accounts.js';
import { auditLog } from '../src/core/db/schema/audit.js';
import { proEvents } from '../src/core/db/schema/pro.js';
import { insertUser } from '../tests/helpers/db-fixtures.js';
import { useTestDb } from '../tests/setup/db.js';
import { DEV_PRO_USER_EMAIL, DEV_REGULAR_USER_EMAIL, seedDev } from './seed-dev.js';
import { seedOwner } from './seed-owner.js';

const t = useTestDb();

describe('seedOwner (postgres)', () => {
  it('throws clear error without leaking password when OWNER_EMAIL or OWNER_PASSWORD is missing or invalid', async () => {
    await expect(seedOwner(t.db, {})).rejects.toThrow('OWNER_EMAIL, OWNER_PASSWORD');

    const secret = 'SuperSecretPassword123!';
    await expect(seedOwner(t.db, { ownerPassword: secret })).rejects.toSatisfy(
      (err: Error) => err.message.includes('OWNER_EMAIL') && !err.message.includes(secret),
    );

    const shortSecret = 'short';
    await expect(
      seedOwner(t.db, { ownerEmail: 'owner@example.uz', ownerPassword: shortSecret }),
    ).rejects.toSatisfy((err: Error) => !err.message.includes(shortSecret));
  });

  it('creates owner idempotently with argon2id hash, role admin, isOwner true, and skips missing admin target', async () => {
    const first = await seedOwner(t.db, {
      ownerEmail: 'Owner@MyHuquqPro.uz',
      ownerPassword: 'OwnerPassword123!',
    });

    expect(first.owner.email).toBe('owner@myhuquqpro.uz');
    expect(first.owner.status).toBe('inserted');
    expect(first.adminPromotion).toEqual({
      email: SEEDED_ADMIN_EMAIL,
      id: null,
      status: 'not_found',
    });

    const [ownerRow] = await t.db.select().from(users).where(eq(users.id, first.owner.id));
    expect(ownerRow?.role).toBe('admin');
    expect(ownerRow?.isOwner).toBe(true);
    expect(ownerRow?.passwordHash).toMatch(/^\$argon2id\$/);
    expect(await verifyPassword(ownerRow!.passwordHash!, 'OwnerPassword123!')).toBe(true);

    const auditsAfterFirst = await t.db.select().from(auditLog);
    expect(auditsAfterFirst).toHaveLength(1);

    const second = await seedOwner(t.db, {
      ownerEmail: 'owner@myhuquqpro.uz',
      ownerPassword: 'OwnerPassword123!',
    });

    expect(second.owner.id).toBe(first.owner.id);
    expect(second.owner.status).toBe('unchanged');
    expect(second.adminPromotion.status).toBe('not_found');

    const allUsers = await t.db.select().from(users);
    expect(allUsers).toHaveLength(1);
    expect(await t.db.select().from(auditLog)).toHaveLength(1);
  });

  it('promotes existing OWNER_EMAIL and existing jnbek93@gmail.com to admin with audit rows idempotently', async () => {
    const existingOwnerCandidate = await insertUser(t.db, {
      email: 'owner@myhuquqpro.uz',
      role: 'user',
      isOwner: false,
      blockedAt: new Date(),
    });
    const adminCandidate = await insertUser(t.db, {
      email: SEEDED_ADMIN_EMAIL,
      googleSub: 'google-sub-nodirbek-1',
      role: 'user',
      isOwner: false,
    });

    const first = await seedOwner(t.db, {
      ownerEmail: 'owner@myhuquqpro.uz',
      ownerPassword: 'OwnerPassword123!',
    });

    expect(first.owner).toEqual({
      id: existingOwnerCandidate.id,
      email: 'owner@myhuquqpro.uz',
      status: 'updated',
    });
    expect(first.adminPromotion).toEqual({
      email: SEEDED_ADMIN_EMAIL,
      id: adminCandidate.id,
      status: 'promoted',
    });

    const [ownerAfter] = await t.db
      .select()
      .from(users)
      .where(eq(users.id, existingOwnerCandidate.id));
    expect(ownerAfter?.role).toBe('admin');
    expect(ownerAfter?.isOwner).toBe(true);
    expect(ownerAfter?.blockedAt).toBeNull();

    const [adminAfter] = await t.db.select().from(users).where(eq(users.id, adminCandidate.id));
    expect(adminAfter?.role).toBe('admin');
    expect(adminAfter?.isOwner).toBe(false);

    const audits = await t.db.select().from(auditLog);
    expect(audits).toHaveLength(2);
    expect(audits.map((a) => [a.entityId, a.action])).toEqual([
      [existingOwnerCandidate.id, 'user.role_change'],
      [adminCandidate.id, 'user.role_change'],
    ]);

    const second = await seedOwner(t.db, {
      ownerEmail: 'owner@myhuquqpro.uz',
      ownerPassword: 'OwnerPassword123!',
    });
    expect(second.owner.status).toBe('unchanged');
    expect(second.adminPromotion.status).toBe('unchanged');
    expect(await t.db.select().from(auditLog)).toHaveLength(2);

    await issueRefreshToken(t.db, { userId: existingOwnerCandidate.id });
    await t.db.insert(passwordResets).values({
      userId: existingOwnerCandidate.id,
      tokenHash: 'reset-hash-1',
      expiresAt: new Date(Date.now() + 60_000),
    });

    const rotated = await seedOwner(t.db, {
      ownerEmail: 'owner@myhuquqpro.uz',
      ownerPassword: 'RotatedPassword456!',
    });
    expect(rotated.owner.status).toBe('updated');
    const [ownerRotated] = await t.db
      .select()
      .from(users)
      .where(eq(users.id, existingOwnerCandidate.id));
    expect(await verifyPassword(ownerRotated!.passwordHash!, 'RotatedPassword456!')).toBe(true);
    expect(await verifyPassword(ownerRotated!.passwordHash!, 'OwnerPassword123!')).toBe(false);

    const [tokenAfterRotate] = await t.db
      .select()
      .from(refreshTokens)
      .where(eq(refreshTokens.userId, existingOwnerCandidate.id));
    expect(tokenAfterRotate?.revokedAt).not.toBeNull();

    const [resetAfterRotate] = await t.db
      .select()
      .from(passwordResets)
      .where(eq(passwordResets.userId, existingOwnerCandidate.id));
    expect(resetAfterRotate?.usedAt).not.toBeNull();
  });

  it('does not promote password-only (googleSub === null) or blocked jnbek93@gmail.com rows', async () => {
    const passwordOnly = await insertUser(t.db, {
      email: SEEDED_ADMIN_EMAIL,
      googleSub: null,
      passwordHash:
        '$argon2id$v=19$m=65536,t=3,p=4$c29tZXNhbHQxMjM0NTY3OA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
      role: 'user',
    });

    const first = await seedOwner(t.db, {
      ownerEmail: 'owner@myhuquqpro.uz',
      ownerPassword: 'OwnerPassword123!',
    });
    expect(first.adminPromotion).toEqual({
      email: SEEDED_ADMIN_EMAIL,
      id: null,
      status: 'not_found',
    });
    const [passwordOnlyAfter] = await t.db
      .select()
      .from(users)
      .where(eq(users.id, passwordOnly.id));
    expect(passwordOnlyAfter?.role).toBe('user');

    await t.db.update(users).set({ deletedAt: new Date() }).where(eq(users.id, passwordOnly.id));

    const blockedVerified = await insertUser(t.db, {
      email: SEEDED_ADMIN_EMAIL,
      googleSub: 'google-sub-nodirbek-blocked',
      blockedAt: new Date(),
      role: 'user',
    });

    const second = await seedOwner(t.db, {
      ownerEmail: 'owner@myhuquqpro.uz',
      ownerPassword: 'OwnerPassword123!',
    });
    expect(second.adminPromotion).toEqual({
      email: SEEDED_ADMIN_EMAIL,
      id: null,
      status: 'not_found',
    });
    const [blockedAfter] = await t.db.select().from(users).where(eq(users.id, blockedVerified.id));
    expect(blockedAfter?.role).toBe('user');
  });
});

describe('seedDev (postgres)', () => {
  it('refuses to run in production without touching the database', async () => {
    await expect(seedDev(t.db, { nodeEnv: 'production' })).rejects.toThrow(
      'seed:dev cannot run in production',
    );
    expect(await t.db.select().from(users)).toHaveLength(0);
  });

  it('creates dev regular + pro accounts and optional owner idempotently', async () => {
    const fixedNow = new Date('2026-12-04T10:00:00.000Z');
    const first = await seedDev(t.db, {
      nodeEnv: 'development',
      ownerEmail: 'owner@myhuquqpro.uz',
      ownerPassword: 'OwnerPassword123!',
      now: () => fixedNow,
    });

    expect(first.ownerResult?.owner.status).toBe('inserted');
    expect(first.accounts.map((a) => [a.email, a.status])).toEqual([
      [DEV_REGULAR_USER_EMAIL, 'inserted'],
      [DEV_PRO_USER_EMAIL, 'inserted'],
    ]);

    const [proUser] = await t.db.select().from(users).where(eq(users.email, DEV_PRO_USER_EMAIL));
    expect(proUser?.proUntil).not.toBeNull();
    expect(proUser!.proUntil!.getTime()).toBeGreaterThan(fixedNow.getTime());
    expect(await t.db.select().from(proEvents)).toHaveLength(1);

    const second = await seedDev(t.db, {
      nodeEnv: 'development',
      ownerEmail: 'owner@myhuquqpro.uz',
      ownerPassword: 'OwnerPassword123!',
      now: () => fixedNow,
    });
    expect(second.ownerResult?.owner.status).toBe('unchanged');
    expect(second.accounts.map((a) => [a.email, a.status])).toEqual([
      [DEV_REGULAR_USER_EMAIL, 'unchanged'],
      [DEV_PRO_USER_EMAIL, 'unchanged'],
    ]);
    expect(await t.db.select().from(users)).toHaveLength(3);
    expect(await t.db.select().from(proEvents)).toHaveLength(1);
  });
});
