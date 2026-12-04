import { and, eq, isNull } from 'drizzle-orm';
import { users } from '../db/schema/accounts.js';
import type { User } from '../db/schema/accounts.js';
import type { Executor } from '../db/tx.js';

export type AuthUser = {
  id: string;
  email: string | null;
  name: string;
  role: User['role'];
  isOwner: boolean;
  locale: string;
  proUntil: Date | null;
  coins: number;
  xp: number;
  attemptsCount: number;
  bestPercent: number | null;
  bestGrade: string | null;
};

export const AUTH_USER_COLUMNS = {
  id: users.id,
  email: users.email,
  name: users.name,
  role: users.role,
  isOwner: users.isOwner,
  locale: users.locale,
  proUntil: users.proUntil,
  coins: users.coins,
  xp: users.xp,
  attemptsCount: users.attemptsCount,
  bestPercent: users.bestPercent,
  bestGrade: users.bestGrade,
};

export async function findActiveUserById(
  executor: Executor,
  userId: string,
): Promise<AuthUser | undefined> {
  const [user] = await executor
    .select(AUTH_USER_COLUMNS)
    .from(users)
    .where(and(eq(users.id, userId), isNull(users.deletedAt), isNull(users.blockedAt)));
  return user;
}
