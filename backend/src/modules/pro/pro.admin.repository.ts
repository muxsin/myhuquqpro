import { and, desc, eq, gt, gte, isNotNull, isNull, lt, lte, or, sql } from 'drizzle-orm';

import type { SQL } from 'drizzle-orm';
import { users } from '../../core/db/schema/accounts.js';
import { proCodes } from '../../core/db/schema/pro.js';
import type { ProCode } from '../../core/db/schema/pro.js';
import type { Executor, Tx } from '../../core/db/tx.js';

export type ProCodeState = 'active' | 'used' | 'expired' | 'revoked';

function all(...conditions: SQL[]): SQL {
  return and(...conditions) ?? sql`true`;
}

function notExpired(now: Date): SQL {
  return or(isNull(proCodes.expiresAt), gt(proCodes.expiresAt, now)) ?? sql`true`;
}

export function proCodeStateCondition(state: ProCodeState, now: Date): SQL {
  switch (state) {
    case 'revoked':
      return isNotNull(proCodes.revokedAt);
    case 'expired':
      return all(
        isNull(proCodes.revokedAt),
        isNotNull(proCodes.expiresAt),
        lte(proCodes.expiresAt, now),
      );
    case 'used':
      return all(
        isNull(proCodes.revokedAt),
        notExpired(now),
        gte(proCodes.usesCount, proCodes.maxUses),
      );
    case 'active':
      return all(
        isNull(proCodes.revokedAt),
        notExpired(now),
        lt(proCodes.usesCount, proCodes.maxUses),
      );
  }
}

export async function listProCodes(
  executor: Executor,
  input: { state: ProCodeState | undefined; now: Date; limit: number; offset: number },
): Promise<{ rows: ProCode[]; total: number }> {
  const where = input.state ? proCodeStateCondition(input.state, input.now) : undefined;
  const rows = await executor
    .select()
    .from(proCodes)
    .where(where)
    .orderBy(desc(proCodes.createdAt), desc(proCodes.id))
    .limit(input.limit)
    .offset(input.offset);
  const [countRow] = await executor
    .select({ total: sql<number>`count(*)::int` })
    .from(proCodes)
    .where(where);
  return { rows, total: countRow?.total ?? 0 };
}

export async function lockProCodeById(tx: Tx, codeId: string): Promise<ProCode | undefined> {
  const [row] = await tx.select().from(proCodes).where(eq(proCodes.id, codeId)).for('update');
  return row;
}

export type LockedAdminProTarget = {
  id: string;
  proUntil: Date | null;
  blockedAt: Date | null;
};

export async function lockUserForAdminPro(
  tx: Tx,
  userId: string,
): Promise<LockedAdminProTarget | undefined> {
  const [row] = await tx
    .select({ id: users.id, proUntil: users.proUntil, blockedAt: users.blockedAt })
    .from(users)
    .where(and(eq(users.id, userId), isNull(users.deletedAt)))
    .for('update');
  return row;
}

export async function revokeProCodeById(
  tx: Tx,
  codeId: string,
  now: Date,
): Promise<ProCode | undefined> {
  const [row] = await tx
    .update(proCodes)
    .set({ revokedAt: now })
    .where(and(eq(proCodes.id, codeId), isNull(proCodes.revokedAt)))
    .returning();
  return row;
}
