import { DrizzleQueryError } from 'drizzle-orm';
import type { PgTransactionConfig } from 'drizzle-orm/pg-core';
import pg from 'pg';
import { describe, expect, it } from 'vitest';
import { DB_TX_MAX_RETRIES } from '../config/constants.js';
import { PG_ERROR } from './errors.js';
import { withTx } from './tx.js';
import type { Tx } from './tx.js';

function dbError(code: string): DrizzleQueryError {
  const cause = new pg.DatabaseError('failed', 0, 'error');
  cause.code = code;
  return new DrizzleQueryError('update', [], cause);
}

function fakeDb() {
  const configs: (PgTransactionConfig | undefined)[] = [];
  const tx = {} as unknown as Tx;
  return {
    configs,
    tx,
    db: {
      transaction: <T>(work: (inner: Tx) => Promise<T>, config?: PgTransactionConfig) => {
        configs.push(config);
        return work(tx);
      },
    },
  };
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
    },
  );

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
  });
});
