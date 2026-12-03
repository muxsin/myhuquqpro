import { setTimeout as sleep } from 'node:timers/promises';
import { getTableName, is, sql } from 'drizzle-orm';
import { PgTable } from 'drizzle-orm/pg-core';
import pg from 'pg';
import { afterAll, beforeAll, beforeEach, inject } from 'vitest';
import { createDb, schema } from '../../src/core/db/client.js';
import type { Database, DbHandle } from '../../src/core/db/client.js';
import { PG_ERROR, isPgError } from '../../src/core/db/errors.js';
import { captureLogger } from '../helpers/capture-logger.js';
import { withDatabase } from './postgres.js';

const WORKER_DB_LOCK_KEY = 3_000_001;
const CREATE_DB_ATTEMPTS = 10;
const CREATE_DB_RETRY_MS = 100;

export const SCHEMA_TABLES: readonly string[] = Object.values(schema)
  .filter((value) => is(value, PgTable))
  .map((table) => getTableName(table));

function workerDatabaseName(): string {
  const poolId = process.env['VITEST_POOL_ID'] ?? '0';
  if (!/^\d+$/.test(poolId)) throw new Error(`unexpected VITEST_POOL_ID: ${poolId}`);
  return `mhp_test_w${poolId}`;
}

export async function createFromTemplate(
  admin: Pick<pg.Client, 'query' | 'escapeIdentifier'>,
  name: string,
  template: string,
): Promise<void> {
  const statement = `create database ${admin.escapeIdentifier(name)} template ${admin.escapeIdentifier(template)}`;
  for (let attempt = 1; ; attempt += 1) {
    try {
      await admin.query(statement);
      return;
    } catch (error) {
      if (attempt >= CREATE_DB_ATTEMPTS || !isPgError(error, PG_ERROR.objectInUse)) throw error;
    }
    await sleep(CREATE_DB_RETRY_MS * attempt);
  }
}

async function ensureWorkerDatabase(): Promise<string> {
  const templateUrl = inject('pgTemplateUrl');
  const template = new URL(templateUrl).pathname.slice(1);
  const name = workerDatabaseName();
  const admin = new pg.Client({ connectionString: withDatabase(templateUrl, 'postgres') });
  await admin.connect();
  try {
    await admin.query('select pg_advisory_lock($1)', [WORKER_DB_LOCK_KEY]);
    const existing = await admin.query('select 1 from pg_database where datname = $1', [name]);
    if (existing.rowCount === 0) {
      await createFromTemplate(admin, name, template);
    }
  } finally {
    await admin.end();
  }
  return withDatabase(templateUrl, name);
}

export async function truncateAll(db: Database): Promise<void> {
  const tables = SCHEMA_TABLES.map((name) => `"${name}"`).join(', ');
  await db.transaction(async (tx) => {
    await tx.execute(sql`set local session_replication_role = replica`);
    await tx.execute(sql.raw(`truncate table ${tables} restart identity cascade`));
  });
}

export type TestDb = {
  readonly db: Database;
  readonly handle: DbHandle;
  readonly url: string;
};

export function useTestDb(): TestDb {
  let state: { handle: DbHandle; url: string } | undefined;

  const current = () => {
    if (!state) throw new Error('test database is not ready; call useTestDb() at file level');
    return state;
  };

  beforeAll(async () => {
    const url = await ensureWorkerDatabase();
    state = { url, handle: createDb({ url, logger: captureLogger('warn').logger }) };
  });

  beforeEach(async () => {
    await truncateAll(current().handle.db);
  });

  afterAll(async () => {
    await state?.handle.close();
    state = undefined;
  });

  return {
    get db() {
      return current().handle.db;
    },
    get handle() {
      return current().handle;
    },
    get url() {
      return current().url;
    },
  };
}
