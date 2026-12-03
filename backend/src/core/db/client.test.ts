import { describe, expect, it } from 'vitest';
import {
  DB_CONNECTION_TIMEOUT_MS,
  DB_IDLE_IN_TX_TIMEOUT_MS,
  DB_POOL_MAX,
  DB_STATEMENT_TIMEOUT_MS,
} from '../config/constants.js';
import { poolConfig } from './client.js';

describe('poolConfig', () => {
  it('bounds connect, statement and idle-in-transaction time', () => {
    expect(poolConfig('postgres://u@h/db')).toEqual({
      connectionString: 'postgres://u@h/db',
      max: DB_POOL_MAX,
      connectionTimeoutMillis: DB_CONNECTION_TIMEOUT_MS,
      statement_timeout: DB_STATEMENT_TIMEOUT_MS,
      idle_in_transaction_session_timeout: DB_IDLE_IN_TX_TIMEOUT_MS,
    });
  });
});
