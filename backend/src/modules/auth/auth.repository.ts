import { and, eq, gt, isNull } from 'drizzle-orm';
import { AUTH_USER_COLUMNS } from '../../core/auth/active-user.js';
import type { AuthUser } from '../../core/auth/active-user.js';
import { passwordResets, users } from '../../core/db/schema/accounts.js';
import type { PasswordReset } from '../../core/db/schema/accounts.js';
import type { Executor } from '../../core/db/tx.js';

export type LiveUserAuthRecord = AuthUser & {
  passwordHash: string | null;
  googleSub: string | null;
  blockedAt: Date | null;
};

const LIVE_USER_AUTH_COLUMNS = {
  ...AUTH_USER_COLUMNS,
  passwordHash: users.passwordHash,
  googleSub: users.googleSub,
  blockedAt: users.blockedAt,
};

export async function findLiveUserByEmail(
  executor: Executor,
  email: string,
): Promise<LiveUserAuthRecord | undefined> {
  const [user] = await executor
    .select(LIVE_USER_AUTH_COLUMNS)
    .from(users)
    .where(and(eq(users.email, email), isNull(users.deletedAt)));
  return user;
}

export async function findLiveUserByGoogleSub(
  executor: Executor,
  googleSub: string,
): Promise<LiveUserAuthRecord | undefined> {
  const [user] = await executor
    .select(LIVE_USER_AUTH_COLUMNS)
    .from(users)
    .where(and(eq(users.googleSub, googleSub), isNull(users.deletedAt)));
  return user;
}

export async function insertAuthUser(
  executor: Executor,
  values: {
    email: string;
    name: string;
    passwordHash: string | null;
    googleSub: string | null;
    locale: string;
  },
): Promise<AuthUser> {
  const [created] = await executor.insert(users).values(values).returning(AUTH_USER_COLUMNS);
  if (!created) {
    throw new Error('Failed to create user');
  }
  return created;
}

export async function linkUserGoogleSub(
  executor: Executor,
  userId: string,
  googleSub: string,
): Promise<AuthUser | undefined> {
  const [updated] = await executor
    .update(users)
    .set({ googleSub, passwordHash: null })
    .where(
      and(
        eq(users.id, userId),
        isNull(users.deletedAt),
        isNull(users.blockedAt),
        isNull(users.googleSub),
      ),
    )
    .returning(AUTH_USER_COLUMNS);
  return updated;
}

export async function invalidateUnusedPasswordResets(
  executor: Executor,
  userId: string,
  now: Date,
): Promise<void> {
  await executor
    .update(passwordResets)
    .set({ usedAt: now })
    .where(and(eq(passwordResets.userId, userId), isNull(passwordResets.usedAt)));
}

export async function createPasswordReset(
  executor: Executor,
  values: { userId: string; tokenHash: string; expiresAt: Date },
): Promise<PasswordReset> {
  const [created] = await executor.insert(passwordResets).values(values).returning();
  if (!created) {
    throw new Error('Failed to create password reset');
  }
  return created;
}

export async function consumePasswordReset(
  executor: Executor,
  tokenHash: string,
  now: Date,
): Promise<PasswordReset | undefined> {
  const [consumed] = await executor
    .update(passwordResets)
    .set({ usedAt: now })
    .where(
      and(
        eq(passwordResets.tokenHash, tokenHash),
        isNull(passwordResets.usedAt),
        gt(passwordResets.expiresAt, now),
      ),
    )
    .returning();
  return consumed;
}

export async function updateActiveUserPassword(
  executor: Executor,
  userId: string,
  passwordHash: string,
): Promise<AuthUser | undefined> {
  const [updated] = await executor
    .update(users)
    .set({ passwordHash })
    .where(and(eq(users.id, userId), isNull(users.deletedAt), isNull(users.blockedAt)))
    .returning(AUTH_USER_COLUMNS);
  return updated;
}
