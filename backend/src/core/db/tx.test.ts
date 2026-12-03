import { DrizzleQueryError } from 'drizzle-orm';
import type { PgTransactionConfig } from 'drizzle-orm/pg-core';
import pg from 'pg';
import { beforeEach, describe, expect, expectTypeOf, it, vi } from 'vitest';
import {
  DB_TX_MAX_RETRIES,
  DB_TX_RETRY_BACKOFF_MAX_MS,
  DB_TX_RETRY_BACKOFF_MIN_MS,
} from '../config/constants.js';
import type { Database } from './client.js';
import { PG_ERROR } from './errors.js';
import { retryBackoffMs, withTx } from './tx.js';
import type { RootDatabase, Tx } from './tx.js';

const sleep = vi.hoisted(() => vi.fn<(ms: number) => Promise<void>>(() => Promise.resolve()));

vi.mock('node:timers/promises', () => ({ setTimeout: sleep }));

beforeEach(() => {
  sleep.mockClear();
});

function dbError(code: string): DrizzleQueryError {
  const cause = new pg.DatabaseError('failed', 0, 'error');
  cause.code = code;
  return new DrizzleQueryError('update', [], cause);
}

function fakeDb() {
  const configs: (PgTransactionConfig | undefined)[] = [];
  const tx = {} as unknown as Tx;
  const db = {
    transaction: <T>(work: (inner: Tx) => Promise<T>, config?: PgTransactionConfig) => {
      configs.push(config);
      return work(tx);
    },
  } as unknown as Database;
  return { configs, tx, db };
}

function failing(errors: Error[], result = 'ok') {
  let calls = 0;
  const work = () => {
    const error = errors[calls];
    calls += 1;
    return error === undefined ? Promise.resolve(result) : Promise.reject(error);
  };
  return { work, calls: () => calls };
}

describe('withTx', () => {
  it('returns the work result and passes the tx and config through', async () => {
    const { db, configs, tx } = fakeDb();
    const result = await withTx(db, (inner) => Promise.resolve(inner === tx ? 'same' : 'other'), {
      isolationLevel: 'serializable',
    });
    expect(result).toBe('same');
    expect(configs).toEqual([{ isolationLevel: 'serializable' }]);
  });

  it.each([PG_ERROR.serializationFailure, PG_ERROR.deadlockDetected])(
    'retries on %s and then succeeds',
    async (code) => {
      const { db } = fakeDb();
      const run = failing([dbError(code), dbError(code)]);
      await expect(withTx(db, run.work)).resolves.toBe('ok');
      expect(run.calls()).toBe(3);
      expect(sleep).toHaveBeenCalledTimes(2);
    },
  );

  it('waits a bounded random backoff between retries', async () => {
    const { db } = fakeDb();
    const random = vi.spyOn(Math, 'random');
    random.mockReturnValueOnce(0).mockReturnValueOnce(0.999999);
    const run = failing([
      dbError(PG_ERROR.serializationFailure),
      dbError(PG_ERROR.deadlockDetected),
    ]);
    await withTx(db, run.work);
    expect(sleep.mock.calls.map(([ms]) => ms)).toEqual([
      DB_TX_RETRY_BACKOFF_MIN_MS,
      DB_TX_RETRY_BACKOFF_MAX_MS,
    ]);
  });

  it('keeps the backoff within bounds', () => {
    for (let i = 0; i < 200; i += 1) {
      const ms = retryBackoffMs();
      expect(Number.isInteger(ms)).toBe(true);
      expect(ms).toBeGreaterThanOrEqual(DB_TX_RETRY_BACKOFF_MIN_MS);
      expect(ms).toBeLessThanOrEqual(DB_TX_RETRY_BACKOFF_MAX_MS);
    }
  });

  it('does not wait before the first try or after the last failure', async () => {
    const { db } = fakeDb();
    const errors = Array.from({ length: DB_TX_MAX_RETRIES + 1 }, () =>
      dbError(PG_ERROR.serializationFailure),
    );
    await expect(withTx(db, failing(errors).work)).rejects.toBeInstanceOf(DrizzleQueryError);
    expect(sleep).toHaveBeenCalledTimes(DB_TX_MAX_RETRIES);
  });

  it('accepts only the root database, not a transaction', () => {
    expectTypeOf<Database>().toExtend<RootDatabase>();
    expectTypeOf<Tx>().not.toExtend<RootDatabase>();
    expectTypeOf(withTx).parameter(0).toEqualTypeOf<RootDatabase>();
  });

  it('gives up after the retry budget and rethrows the last error', async () => {
    const { db } = fakeDb();
    const last = dbError(PG_ERROR.serializationFailure);
    const errors = [
      ...Array.from({ length: DB_TX_MAX_RETRIES }, () => dbError(PG_ERROR.serializationFailure)),
      last,
    ];
    const run = failing(errors);
    await expect(withTx(db, run.work)).rejects.toBe(last);
    expect(run.calls()).toBe(DB_TX_MAX_RETRIES + 1);
  });

  it('honours a custom retry count', async () => {
    const { db } = fakeDb();
    const run = failing([dbError(PG_ERROR.serializationFailure)]);
    await expect(withTx(db, run.work, { retries: 0 })).rejects.toBeInstanceOf(DrizzleQueryError);
    expect(run.calls()).toBe(1);
  });

  it('does not retry other errors', async () => {
    const { db } = fakeDb();
    const unique = dbError(PG_ERROR.uniqueViolation);
    const run = failing([unique]);
    await expect(withTx(db, run.work)).rejects.toBe(unique);
    expect(run.calls()).toBe(1);

    const plain = failing([new Error('boom')]);
    await expect(withTx(db, plain.work)).rejects.toThrow('boom');
    expect(plain.calls()).toBe(1);
    expect(sleep).not.toHaveBeenCalled();
  });
});
