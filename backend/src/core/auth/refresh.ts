import { randomUUID } from 'node:crypto';
import { and, eq, isNull } from 'drizzle-orm';
import { REFRESH_TOKEN_TTL_DAYS_DEFAULT } from '../config/constants.js';
import { refreshTokens } from '../db/schema/accounts.js';
import type { RefreshToken } from '../db/schema/accounts.js';
import { withTx } from '../db/tx.js';
import type { Executor, RootDatabase } from '../db/tx.js';
import { AppError } from '../http/app-error.js';
import { findActiveUserById } from './active-user.js';
import type { AuthUser } from './active-user.js';
import { generateOpaqueToken, hashToken } from './tokens.js';

const MS_PER_DAY = 24 * 60 * 60_000;

export type IssueRefreshTokenInput = {
  userId: string;
  ttlDays?: number | undefined;
  familyId?: string | undefined;
  ip?: string | null | undefined;
  userAgent?: string | null | undefined;
  now?: Date | undefined;
};

export type IssuedRefreshToken = {
  token: string;
  record: RefreshToken;
};

export type RotateRefreshTokenInput = {
  token: string;
  ttlDays?: number | undefined;
  ip?: string | null | undefined;
  userAgent?: string | null | undefined;
  now?: Date | undefined;
  onReuse?: ((info: { userId: string; familyId: string }) => void | Promise<void>) | undefined;
};

export type RotatedRefreshToken = IssuedRefreshToken & {
  user: AuthUser;
};

export async function issueRefreshToken(
  executor: Executor,
  input: IssueRefreshTokenInput,
): Promise<IssuedRefreshToken> {
  const now = input.now ?? new Date();
  const ttlDays = input.ttlDays ?? REFRESH_TOKEN_TTL_DAYS_DEFAULT;
  const familyId = input.familyId ?? randomUUID();
  const token = generateOpaqueToken();
  const tokenHash = hashToken(token);
  const expiresAt = new Date(now.getTime() + ttlDays * MS_PER_DAY);

  const [record] = await executor
    .insert(refreshTokens)
    .values({
      userId: input.userId,
      familyId,
      tokenHash,
      expiresAt,
      ip: input.ip ?? null,
      userAgent: input.userAgent ?? null,
    })
    .returning();

  if (!record) {
    throw new Error('Failed to insert refresh token');
  }
  return { token, record };
}

export async function rotateRefreshToken(
  db: RootDatabase,
  input: RotateRefreshTokenInput,
): Promise<RotatedRefreshToken> {
  const now = input.now ?? new Date();
  const tokenHash = hashToken(input.token);

  const outcome = await withTx(db, async (tx) => {
    const [existing] = await tx
      .select()
      .from(refreshTokens)
      .where(eq(refreshTokens.tokenHash, tokenHash))
      .for('update');

    if (!existing) {
      return { ok: false as const, reason: 'not_found' as const };
    }

    if (existing.revokedAt !== null) {
      await tx
        .update(refreshTokens)
        .set({ revokedAt: now })
        .where(and(eq(refreshTokens.familyId, existing.familyId), isNull(refreshTokens.revokedAt)));
      return {
        ok: false as const,
        reason: 'reused' as const,
        userId: existing.userId,
        familyId: existing.familyId,
      };
    }

    const user = await findActiveUserById(tx, existing.userId);
    if (!user) {
      await tx
        .update(refreshTokens)
        .set({ revokedAt: now })
        .where(and(eq(refreshTokens.familyId, existing.familyId), isNull(refreshTokens.revokedAt)));
      return { ok: false as const, reason: 'user_inactive' as const };
    }

    if (existing.expiresAt.getTime() <= now.getTime()) {
      await tx
        .update(refreshTokens)
        .set({ revokedAt: now })
        .where(eq(refreshTokens.id, existing.id));
      return { ok: false as const, reason: 'expired' as const };
    }

    const issued = await issueRefreshToken(tx, {
      userId: existing.userId,
      familyId: existing.familyId,
      ttlDays: input.ttlDays,
      ip: input.ip,
      userAgent: input.userAgent,
      now,
    });

    await tx
      .update(refreshTokens)
      .set({ revokedAt: now, replacedBy: issued.record.id })
      .where(eq(refreshTokens.id, existing.id));

    return { ok: true as const, ...issued, user };
  });

  if (!outcome.ok) {
    if (outcome.reason === 'reused' && input.onReuse) {
      await input.onReuse({ userId: outcome.userId, familyId: outcome.familyId });
    }
    throw new AppError('UNAUTHORIZED', 'Invalid or expired refresh token');
  }

  return { token: outcome.token, record: outcome.record, user: outcome.user };
}

export async function revokeRefreshFamilyByToken(
  executor: Executor,
  rawToken: string,
  now = new Date(),
): Promise<{ userId: string; familyId: string } | null> {
  const tokenHash = hashToken(rawToken);
  const [found] = await executor
    .select({ userId: refreshTokens.userId, familyId: refreshTokens.familyId })
    .from(refreshTokens)
    .where(eq(refreshTokens.tokenHash, tokenHash));
  if (!found) return null;

  await executor
    .update(refreshTokens)
    .set({ revokedAt: now })
    .where(and(eq(refreshTokens.familyId, found.familyId), isNull(refreshTokens.revokedAt)));
  return found;
}

export async function revokeAllUserSessions(
  executor: Executor,
  userId: string,
  now = new Date(),
): Promise<void> {
  await executor
    .update(refreshTokens)
    .set({ revokedAt: now })
    .where(and(eq(refreshTokens.userId, userId), isNull(refreshTokens.revokedAt)));
}
