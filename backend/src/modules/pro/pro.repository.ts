import { and, eq, gte, isNull, lt, sql } from 'drizzle-orm';
import { users } from '../../core/db/schema/accounts.js';
import { ledger } from '../../core/db/schema/activity.js';
import { proCodes, proEvents } from '../../core/db/schema/pro.js';
import type { ProCode, ProEvent } from '../../core/db/schema/pro.js';
import type { Executor, Tx } from '../../core/db/tx.js';

export type InsertProCodeInput = {
  codeHash: string;
  codeHint: string;
  durationDays: number;
  maxUses: number;
  expiresAt: Date | null;
  note: string | null;
  createdBy: string | null;
};

export type LockedProUser = {
  id: string;
  coins: number;
  proUntil: Date | null;
};

export async function insertProCode(
  executor: Executor,
  input: InsertProCodeInput,
): Promise<ProCode> {
  const [row] = await executor
    .insert(proCodes)
    .values({
      codeHash: input.codeHash,
      codeHint: input.codeHint,
      durationDays: input.durationDays,
      maxUses: input.maxUses,
      expiresAt: input.expiresAt,
      note: input.note,
      createdBy: input.createdBy,
    })
    .returning();
  if (!row) {
    throw new Error('Failed to create PRO code');
  }
  return row;
}

export async function findAndLockProCodeByHash(
  tx: Tx,
  codeHash: string,
): Promise<ProCode | undefined> {
  const [row] = await tx
    .select()
    .from(proCodes)
    .where(eq(proCodes.codeHash, codeHash))
    .for('update');
  return row;
}

export async function hasUserRedeemedCode(
  tx: Tx,
  codeId: string,
  userId: string,
): Promise<boolean> {
  const [row] = await tx
    .select({ id: proEvents.id })
    .from(proEvents)
    .where(and(eq(proEvents.codeId, codeId), eq(proEvents.userId, userId)))
    .limit(1);
  return row !== undefined;
}

export async function incrementProCodeUses(tx: Tx, codeId: string): Promise<ProCode | undefined> {
  const [updated] = await tx
    .update(proCodes)
    .set({ usesCount: sql`${proCodes.usesCount} + 1` })
    .where(and(eq(proCodes.id, codeId), lt(proCodes.usesCount, proCodes.maxUses)))
    .returning();
  return updated;
}

export async function lockActiveUserForProUpdate(
  tx: Tx,
  userId: string,
): Promise<LockedProUser | undefined> {
  const [row] = await tx
    .select({
      id: users.id,
      coins: users.coins,
      proUntil: users.proUntil,
    })
    .from(users)
    .where(and(eq(users.id, userId), isNull(users.deletedAt), isNull(users.blockedAt)))
    .for('update');
  return row;
}

export async function updateUserProUntil(tx: Tx, userId: string, proUntil: Date): Promise<void> {
  await tx.update(users).set({ proUntil }).where(eq(users.id, userId));
}

export async function hasProPurchaseLedgerEntry(
  tx: Tx,
  userId: string,
  requestId: string,
): Promise<boolean> {
  const [row] = await tx
    .select({ id: ledger.id })
    .from(ledger)
    .where(
      and(
        eq(ledger.userId, userId),
        eq(ledger.reason, 'pro_purchase'),
        eq(ledger.refId, requestId),
      ),
    )
    .limit(1);
  return row !== undefined;
}

export async function insertProPurchaseLedger(
  tx: Tx,
  input: { userId: string; coinsDelta: number; requestId: string },
): Promise<void> {
  await tx.insert(ledger).values({
    userId: input.userId,
    coinsDelta: input.coinsDelta,
    xpDelta: 0,
    reason: 'pro_purchase',
    refId: input.requestId,
  });
}

export async function debitUserCoinsAndSetPro(
  tx: Tx,
  input: { userId: string; price: number; proUntil: Date },
): Promise<{ coins: number; proUntil: Date | null } | undefined> {
  const [updated] = await tx
    .update(users)
    .set({
      coins: sql`${users.coins} - ${input.price}`,
      proUntil: input.proUntil,
    })
    .where(and(eq(users.id, input.userId), gte(users.coins, input.price)))
    .returning({
      coins: users.coins,
      proUntil: users.proUntil,
    });
  return updated;
}

export async function insertProEvent(
  tx: Tx,
  input: {
    userId: string;
    source: 'code' | 'coins' | 'admin';
    codeId: string | null;
    days: number;
    proUntilAfter: Date;
    createdBy: string | null;
  },
): Promise<ProEvent> {
  const [row] = await tx
    .insert(proEvents)
    .values({
      userId: input.userId,
      source: input.source,
      codeId: input.codeId,
      days: input.days,
      proUntilAfter: input.proUntilAfter,
      createdBy: input.createdBy,
    })
    .returning();
  if (!row) {
    throw new Error('Failed to create PRO event');
  }
  return row;
}
