import { drizzle } from 'drizzle-orm/node-postgres';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import { withTimeout } from '../cache/with-timeout.js';
import {
  DB_CONNECTION_TIMEOUT_MS,
  DB_IDLE_IN_TX_TIMEOUT_MS,
  DB_PING_TIMEOUT_MS,
  DB_POOL_MAX,
  DB_STATEMENT_TIMEOUT_MS,
} from '../config/constants.js';
import type { Logger } from '../logger/logger.js';
import * as accounts from './schema/accounts.js';
import * as activity from './schema/activity.js';
import * as audit from './schema/audit.js';
import * as content from './schema/content.js';
import * as pro from './schema/pro.js';

export const schema = { ...accounts, ...content, ...activity, ...pro, ...audit };

export type Database = NodePgDatabase<typeof schema>;

export type DbHandle = {
  readonly db: Database;
  ping: () => Promise<boolean>;
  close: () => Promise<void>;
};

export type CreateDbOptions = {
  url: string;
  logger: Logger;
};

export function poolConfig(url: string): pg.PoolConfig {
  return {
    connectionString: url,
    max: DB_POOL_MAX,
    connectionTimeoutMillis: DB_CONNECTION_TIMEOUT_MS,
    statement_timeout: DB_STATEMENT_TIMEOUT_MS,
    idle_in_transaction_session_timeout: DB_IDLE_IN_TX_TIMEOUT_MS,
  };
}

export function createDb({ url, logger }: CreateDbOptions): DbHandle {
  const pool = new pg.Pool(poolConfig(url));
  pool.on('error', (error) => {
    logger.error({ err: error }, 'postgres pool error');
  });
  const db = drizzle(pool, { schema, casing: 'snake_case' });

  return {
    db,
    ping: async () => {
      try {
        await withTimeout(pool.query('select 1'), DB_PING_TIMEOUT_MS);
        return true;
      } catch {
        return false;
      }
    },
    close: () => pool.end(),
  };
}
