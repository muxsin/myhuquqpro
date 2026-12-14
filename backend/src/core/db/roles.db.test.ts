import { readFile } from 'node:fs/promises';
import { eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { expectPgError, insertUser } from '../../../tests/helpers/db-fixtures.js';
import {
  ADMIN_DB,
  MIGRATIONS_DIR,
  WORKER_DB_PREFIX,
  withDatabase,
} from '../../../tests/setup/postgres.js';
import { schema } from './client.js';
import type { Database } from './client.js';
import { PG_ERROR } from './errors.js';
import { users } from './schema/accounts.js';
import { auditLog } from './schema/audit.js';

const APP_ROLE = 'myhuquqpro';
const OWNER_ROLE = 'myhuquqpro_owner';
const EXTENSIONS = ['citext', 'pgcrypto', 'pg_trgm'] as const;
const ROLES_SQL = new URL('../../../../deploy/postgres/roles.sql', import.meta.url);
const DB_NAME = `${WORKER_DB_PREFIX}roles_${process.pid}`;

const adminUrl = withDatabase(inject('pgTemplateUrl'), ADMIN_DB);
const dbUrl = withDatabase(adminUrl, DB_NAME);

async function asSuperuser<T>(url: string, run: (client: pg.Client) => Promise<T>): Promise<T> {
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  try {
    return await run(client);
  } finally {
    await client.end();
  }
}

async function ensureRole(client: pg.Client, role: string): Promise<void> {
  await client.query(`
    do $$
    begin
      if not exists (select 1 from pg_roles where rolname = '${role}') then
        create role ${client.escapeIdentifier(role)} nologin;
      end if;
    exception when duplicate_object or unique_violation then null;
    end
    $$`);
}

async function dropDatabase(): Promise<void> {
  await asSuperuser(adminUrl, async (admin) => {
    await admin.query(
      'select pg_terminate_backend(pid) from pg_stat_activity where datname = $1 and pid <> pg_backend_pid()',
      [DB_NAME],
    );
    await admin.query(`drop database if exists ${admin.escapeIdentifier(DB_NAME)}`);
  });
}

let appPool: pg.Pool | undefined;
let appDb: Database | undefined;

function app(): { pool: pg.Pool; db: Database } {
  if (!appPool || !appDb) throw new Error('app connection is not ready');
  return { pool: appPool, db: appDb };
}

beforeAll(async () => {
  const rolesSql = await readFile(ROLES_SQL, 'utf8');
  await dropDatabase();
  await asSuperuser(adminUrl, async (admin) => {
    await ensureRole(admin, APP_ROLE);
    await ensureRole(admin, OWNER_ROLE);
    await admin.query(
      `create database ${admin.escapeIdentifier(DB_NAME)} owner ${admin.escapeIdentifier(OWNER_ROLE)}`,
    );
  });
  await asSuperuser(dbUrl, async (client) => {
    for (const extension of EXTENSIONS) {
      await client.query(`create extension if not exists ${client.escapeIdentifier(extension)}`);
    }
    await client.query(rolesSql);
  });

  const ownerPool = new pg.Pool({
    connectionString: dbUrl,
    max: 1,
    options: `-c role=${OWNER_ROLE}`,
  });
  try {
    await migrate(drizzle(ownerPool), { migrationsFolder: MIGRATIONS_DIR });
  } finally {
    await ownerPool.end();
  }

  await asSuperuser(dbUrl, async (client) => {
    await client.query(rolesSql);
  });

  appPool = new pg.Pool({ connectionString: dbUrl, max: 1, options: `-c role=${APP_ROLE}` });
  appDb = drizzle(appPool, { schema, casing: 'snake_case' });
});

afterAll(async () => {
  await appPool?.end();
  appPool = undefined;
  appDb = undefined;
  await dropDatabase();
});

describe('app role', () => {
  it('runs as the app role, not a superuser', async () => {
    const { rows } = await app().pool.query<{ role: string; su: string }>(
      "select current_user as role, current_setting('is_superuser') as su",
    );
    expect(rows[0]).toEqual({ role: APP_ROLE, su: 'off' });
  });

  it('reads and writes users and appends to audit_log', async () => {
    const { db } = app();
    const user = await insertUser(db);
    const found = await db.select({ id: users.id }).from(users).where(eq(users.id, user.id));
    expect(found).toEqual([{ id: user.id }]);

    const [entry] = await db
      .insert(auditLog)
      .values({ actorId: user.id, action: 'role.check', entity: 'user', entityId: user.id })
      .returning({ id: auditLog.id });
    expect(entry?.id).toBeDefined();
  });

  it.each([
    [
      'disable the audit_log trigger',
      'alter table audit_log disable trigger audit_log_no_update_delete',
    ],
    ['disable all audit_log triggers', 'alter table audit_log disable trigger all'],
    ['drop users', 'drop table users'],
    ['truncate users', 'truncate table users'],
    ['create a table', 'create table role_probe (id int)'],
    ['create a temp table', 'create temp table role_probe (id int)'],
    ['update audit_log', "update audit_log set action = 'tampered'"],
    ['delete audit_log', 'delete from audit_log'],
    ['truncate audit_log', 'truncate table audit_log'],
    ['skip triggers', 'set session_replication_role = replica'],
    ['read the migrations journal', 'select * from drizzle.__drizzle_migrations'],
    ['create a schema', 'create schema role_probe'],
  ])('cannot %s', async (_label, statement) => {
    await expectPgError(app().pool.query(statement), PG_ERROR.insufficientPrivilege);
  });
});

describe('ownership', () => {
  it('gives every relation in public to the owner role', async () => {
    const { rows } = await asSuperuser(dbUrl, (client) =>
      client.query<{ name: string; owner: string }>(
        `select c.relname as name, pg_get_userbyid(c.relowner) as owner
           from pg_class c
           join pg_namespace n on n.oid = c.relnamespace
          where n.nspname = 'public' and c.relkind in ('r', 'p', 'S', 'v', 'm')`,
      ),
    );
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.filter((row) => row.owner !== OWNER_ROLE)).toEqual([]);
  });

  it('gives the drizzle schema and the database to the owner role', async () => {
    const { rows } = await asSuperuser(dbUrl, (client) =>
      client.query<{ schema_owner: string; db_owner: string }>(
        `select pg_get_userbyid(n.nspowner) as schema_owner,
                pg_get_userbyid(d.datdba) as db_owner
           from pg_namespace n, pg_database d
          where n.nspname = 'drizzle' and d.datname = current_database()`,
      ),
    );
    expect(rows).toEqual([{ schema_owner: OWNER_ROLE, db_owner: OWNER_ROLE }]);
  });
});
