import { and, desc, eq, ilike, isNotNull, isNull, or, sql } from 'drizzle-orm';
import type { SQL } from 'drizzle-orm';
import { users } from '../../core/db/schema/accounts.js';
import type { Executor, Tx } from '../../core/db/tx.js';
import type { AdminListUsersQuery } from './users.admin.schema.js';

export const ADMIN_USER_COLUMNS = {
  id: users.id,
  name: users.name,
  email: users.email,
  role: users.role,
  isOwner: users.isOwner,
  coins: users.coins,
  proUntil: users.proUntil,
  blockedAt: users.blockedAt,
  createdAt: users.createdAt,
};

export type AdminUserRow = {
  id: string;
  name: string;
  email: string | null;
  role: 'user' | 'admin';
  isOwner: boolean;
  coins: number;
  proUntil: Date | null;
  blockedAt: Date | null;
  createdAt: Date;
};

export function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (char) => `\\${char}`);
}

function listConditions(filter: Pick<AdminListUsersQuery, 'q' | 'role' | 'status'>): SQL[] {
  const conditions: SQL[] = [isNull(users.deletedAt)];
  if (filter.q !== undefined) {
    const pattern = `%${escapeLike(filter.q)}%`;
    const match = or(ilike(users.name, pattern), ilike(users.email, pattern));
    if (match) conditions.push(match);
  }
  if (filter.role !== undefined) conditions.push(eq(users.role, filter.role));
  if (filter.status === 'blocked') conditions.push(isNotNull(users.blockedAt));
  if (filter.status === 'active') conditions.push(isNull(users.blockedAt));
  return conditions;
}

export async function listAdminUsers(
  executor: Executor,
  filter: Pick<AdminListUsersQuery, 'q' | 'role' | 'status'> & { limit: number; offset: number },
): Promise<{ rows: AdminUserRow[]; total: number }> {
  const where = and(...listConditions(filter));
  const rows = await executor
    .select(ADMIN_USER_COLUMNS)
    .from(users)
    .where(where)
    .orderBy(desc(users.createdAt), desc(users.id))
    .limit(filter.limit)
    .offset(filter.offset);
  const [countRow] = await executor
    .select({ total: sql<number>`count(*)::int` })
    .from(users)
    .where(where);
  return { rows, total: countRow?.total ?? 0 };
}

export async function lockUserForAdmin(tx: Tx, userId: string): Promise<AdminUserRow | undefined> {
  const [row] = await tx
    .select(ADMIN_USER_COLUMNS)
    .from(users)
    .where(and(eq(users.id, userId), isNull(users.deletedAt)))
    .for('update');
  return row;
}

export async function setUserBlockedAt(
  tx: Tx,
  userId: string,
  blockedAt: Date | null,
): Promise<AdminUserRow | undefined> {
  const [row] = await tx
    .update(users)
    .set({ blockedAt })
    .where(
      and(
        eq(users.id, userId),
        isNull(users.deletedAt),
        blockedAt === null ? isNotNull(users.blockedAt) : isNull(users.blockedAt),
      ),
    )
    .returning(ADMIN_USER_COLUMNS);
  return row;
}
