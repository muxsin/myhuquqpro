import { and, eq, isNull } from 'drizzle-orm';
import { AUTH_USER_COLUMNS } from '../../core/auth/active-user.js';
import type { AuthUser } from '../../core/auth/active-user.js';
import { users } from '../../core/db/schema/accounts.js';
import type { Executor } from '../../core/db/tx.js';

export type UpdateMePatch = {
  name?: string | undefined;
  locale?: string | undefined;
};

export async function updateActiveUserProfile(
  executor: Executor,
  userId: string,
  patch: UpdateMePatch,
): Promise<AuthUser | undefined> {
  const updates: { name?: string; locale?: string } = {};
  if (patch.name !== undefined) updates.name = patch.name;
  if (patch.locale !== undefined) updates.locale = patch.locale;

  if (Object.keys(updates).length === 0) {
    return undefined;
  }

  const [updated] = await executor
    .update(users)
    .set(updates)
    .where(and(eq(users.id, userId), isNull(users.deletedAt), isNull(users.blockedAt)))
    .returning(AUTH_USER_COLUMNS);
  return updated;
}
