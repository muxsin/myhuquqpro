import type { PgTransactionConfig } from 'drizzle-orm/pg-core';
import { DB_TX_MAX_RETRIES } from '../config/constants.js';
import type { Database } from './client.js';
import { PG_ERROR, isPgError } from './errors.js';

export type Tx = Parameters<Parameters<Database['transaction']>[0]>[0];

export type Executor = Database | Tx;

export type TxOptions = PgTransactionConfig & { retries?: number };

function isRetryable(error: unknown): boolean {
  return (
    isPgError(error, PG_ERROR.serializationFailure) || isPgError(error, PG_ERROR.deadlockDetected)
  );
}

export async function withTx<T>(
  db: Pick<Database, 'transaction'>,
  work: (tx: Tx) => Promise<T>,
  options: TxOptions = {},
): Promise<T> {
  const { retries = DB_TX_MAX_RETRIES, ...config } = options;
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await db.transaction(work, config);
    } catch (error) {
      if (attempt >= retries || !isRetryable(error)) throw error;
    }
  }
}
