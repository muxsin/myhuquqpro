import { setTimeout as sleep } from 'node:timers/promises';
import { PostgreSqlContainer } from '@testcontainers/postgresql';
import type { StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import pg from 'pg';
import type { TestProject } from 'vitest/node';
import { PG_ERROR, isPgError } from '../../src/core/db/errors.js';
import {
  ADMIN_DB,
  MIGRATIONS_DIR,
  PG_IMAGE,
  TEMPLATE_DB,
  WORKER_DB_PREFIX,
  resolvePgTarget,
  withDatabase,
} from './postgres.js';

const DROP_DB_ATTEMPTS = 10;
const DROP_DB_RETRY_MS = 100;

let container: StartedPostgreSqlContainer | undefined;
let externalAdminUrl: string | undefined;

async function dropDatabase(
  admin: Pick<pg.Client, 'query' | 'escapeIdentifier'>,
  name: string,
): Promise<void> {
  const statement = `drop database if exists ${admin.escapeIdentifier(name)}`;
  for (let attempt = 1; ; attempt += 1) {
    try {
      await admin.query(statement);
      return;
    } catch (error) {
      if (attempt >= DROP_DB_ATTEMPTS || !isPgError(error, PG_ERROR.objectInUse)) throw error;
    }
    await sleep(DROP_DB_RETRY_MS * attempt);
  }
}

async function cleanupTestDatabases(admin: pg.Client): Promise<void> {
  const { rows } = await admin.query<{ datname: string }>(
    'select datname from pg_database where datname = $1 or starts_with(datname, $2)',
    [TEMPLATE_DB, WORKER_DB_PREFIX],
  );
  const targets = rows
    .map((row) => row.datname)
    .filter((name) => name === TEMPLATE_DB || name.startsWith(WORKER_DB_PREFIX));
  if (targets.length === 0) return;

  await admin.query(
    'select pg_terminate_backend(pid) from pg_stat_activity where datname = any($1::text[]) and pid <> pg_backend_pid()',
    [targets],
  );

  for (const name of targets) {
    await dropDatabase(admin, name);
  }
}

async function runMigrations(templateUrl: string): Promise<void> {
  const pool = new pg.Pool({ connectionString: templateUrl, max: 1 });
  try {
    await migrate(drizzle(pool), { migrationsFolder: MIGRATIONS_DIR });
  } finally {
    await pool.end();
  }
}

export async function setup(project: TestProject): Promise<void> {
  const target = await resolvePgTarget();
  if (!target) {
    throw new Error('No Postgres runtime available for db tests');
  }

  if (target.kind === 'testcontainers') {
    container = await new PostgreSqlContainer(PG_IMAGE).withDatabase(TEMPLATE_DB).start();
    const templateUrl = container.getConnectionUri();
    await runMigrations(templateUrl);
    project.provide('pgTemplateUrl', templateUrl);
    return;
  }

  const adminUrl = withDatabase(target.url, ADMIN_DB);
  const templateUrl = withDatabase(target.url, TEMPLATE_DB);
  const admin = new pg.Client({ connectionString: adminUrl });
  await admin.connect();
  try {
    await cleanupTestDatabases(admin);
    await admin.query(`create database ${admin.escapeIdentifier(TEMPLATE_DB)}`);
  } finally {
    await admin.end();
  }

  externalAdminUrl = adminUrl;
  try {
    await runMigrations(templateUrl);
  } catch (error) {
    await teardown();
    throw error;
  }
  project.provide('pgTemplateUrl', templateUrl);
}

export async function teardown(): Promise<void> {
  if (container) {
    await container.stop();
    container = undefined;
  }

  if (externalAdminUrl) {
    const admin = new pg.Client({ connectionString: externalAdminUrl });
    await admin.connect();
    try {
      await cleanupTestDatabases(admin);
    } finally {
      await admin.end();
      externalAdminUrl = undefined;
    }
  }
}
