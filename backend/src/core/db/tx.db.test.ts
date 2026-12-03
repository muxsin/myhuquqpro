import { randomUUID } from 'node:crypto';
import { and, eq, gte, sql } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { expectPgError, insertUser, settle } from '../../../tests/helpers/db-fixtures.js';
import { useTestDb } from '../../../tests/setup/db.js';
import { DB_TX_MAX_RETRIES } from '../config/constants.js';
import { PG_ERROR, isPgError } from './errors.js';
import { users } from './schema/accounts.js';
import { ledger } from './schema/activity.js';
import { withTx } from './tx.js';
import type { Tx } from './tx.js';

const t = useTestDb();

const CONCURRENCY = 10;

async function coinsOf(userId: string): Promise<number> {
  const [row] = await t.db.select({ coins: users.coins }).from(users).where(eq(users.id, userId));
  return row!.coins;
}

async function ledgerCount(userId: string): Promise<number> {
  return (await t.db.select().from(ledger).where(eq(ledger.userId, userId))).length;
}

async function addCoins(tx: Tx, userId: string, delta: number, refId: string) {
  await tx
    .update(users)
    .set({ coins: sql`${users.coins} + ${delta}` })
    .where(eq(users.id, userId));
  await tx.insert(ledger).values({ userId, coinsDelta: delta, reason: 'quiz_reward', refId });
}

function raiseSerializationFailure(tx: Tx) {
  return tx.execute(
    sql`do $$ begin raise exception 'forced' using errcode = 'serialization_failure'; end $$`,
  );
}

describe('withTx', () => {
  it('commits the balance change and the ledger row together', async () => {
    const user = await insertUser(t.db);
    await withTx(t.db, (tx) => addCoins(tx, user.id, 15, randomUUID()));
    expect(await coinsOf(user.id)).toBe(15);
    expect(await ledgerCount(user.id)).toBe(1);
  });

  it('rolls back the balance change when the ledger insert fails', async () => {
    const user = await insertUser(t.db, { coins: 5 });
    const refId = randomUUID();
    await withTx(t.db, (tx) => addCoins(tx, user.id, 10, refId));

    await expectPgError(
      withTx(t.db, (tx) => addCoins(tx, user.id, 10, refId)),
      PG_ERROR.uniqueViolation,
      'ledger_user_reason_ref_key',
    );
    expect(await coinsOf(user.id)).toBe(15);
    expect(await ledgerCount(user.id)).toBe(1);
  });

  it('rolls back everything when the work throws', async () => {
    const user = await insertUser(t.db);
    const error = await settle(
      withTx(t.db, async (tx) => {
        await addCoins(tx, user.id, 10, randomUUID());
        throw new Error('boom');
      }),
    );
    expect(error).toEqual(new Error('boom'));
    expect(await coinsOf(user.id)).toBe(0);
    expect(await ledgerCount(user.id)).toBe(0);
  });

  it('retries a real serialization failure and keeps only the committed attempt', async () => {
    const user = await insertUser(t.db);
    let runs = 0;
    await withTx(t.db, async (tx) => {
      runs += 1;
      await addCoins(tx, user.id, 7, randomUUID());
      if (runs === 1) await raiseSerializationFailure(tx);
    });
    expect(runs).toBe(2);
    expect(await coinsOf(user.id)).toBe(7);
    expect(await ledgerCount(user.id)).toBe(1);
  });

  it('gives up after the retry budget with nothing written', async () => {
    const user = await insertUser(t.db);
    let runs = 0;
    const error = await settle(
      withTx(t.db, async (tx) => {
        runs += 1;
        await addCoins(tx, user.id, 7, randomUUID());
        await raiseSerializationFailure(tx);
      }),
    );
    expect(isPgError(error, PG_ERROR.serializationFailure)).toBe(true);
    expect(runs).toBe(DB_TX_MAX_RETRIES + 1);
    expect(await coinsOf(user.id)).toBe(0);
    expect(await ledgerCount(user.id)).toBe(0);
  });
});

describe('coins under concurrency', () => {
  it('a conditional debit lets exactly the affordable spends through', async () => {
    const user = await insertUser(t.db, { coins: 100 });
    const spend = () =>
      withTx(t.db, async (tx) => {
        const [row] = await tx
          .update(users)
          .set({ coins: sql`${users.coins} - 30` })
          .where(and(eq(users.id, user.id), gte(users.coins, 30)))
          .returning({ coins: users.coins });
        if (!row) return false;
        await tx.insert(ledger).values({
          userId: user.id,
          coinsDelta: -30,
          reason: 'pro_purchase',
          refId: randomUUID(),
        });
        return true;
      });

    const results = await Promise.all(Array.from({ length: CONCURRENCY }, spend));
    expect(results.filter(Boolean)).toHaveLength(3);
    expect(await coinsOf(user.id)).toBe(10);
    expect(await ledgerCount(user.id)).toBe(3);
  });

  it('the check constraint stops unguarded debits from going below zero', async () => {
    const user = await insertUser(t.db, { coins: 100 });
    const results = await Promise.allSettled(
      Array.from({ length: CONCURRENCY }, () =>
        withTx(t.db, (tx) => addCoins(tx, user.id, -30, randomUUID())),
      ),
    );
    const rejected = results.filter((result) => result.status === 'rejected');
    expect(rejected).toHaveLength(CONCURRENCY - 3);
    for (const result of rejected) {
      expect(isPgError(result.reason, PG_ERROR.checkViolation, 'users_coins_check')).toBe(true);
    }
    expect(await coinsOf(user.id)).toBe(10);
    expect(await ledgerCount(user.id)).toBe(3);
  });

  it('a replayed reward with the same ref is applied once', async () => {
    const user = await insertUser(t.db);
    const attemptId = randomUUID();
    const reward = () =>
      withTx(t.db, async (tx) => {
        const inserted = await tx
          .insert(ledger)
          .values({ userId: user.id, coinsDelta: 20, reason: 'quiz_reward', refId: attemptId })
          .onConflictDoNothing({ target: [ledger.userId, ledger.reason, ledger.refId] })
          .returning({ id: ledger.id });
        if (inserted.length === 0) return false;
        await tx
          .update(users)
          .set({ coins: sql`${users.coins} + 20` })
          .where(eq(users.id, user.id));
        return true;
      });

    const results = await Promise.all(Array.from({ length: CONCURRENCY }, reward));
    expect(results.filter(Boolean)).toHaveLength(1);
    expect(await coinsOf(user.id)).toBe(20);
    expect(await ledgerCount(user.id)).toBe(1);
  });
});
