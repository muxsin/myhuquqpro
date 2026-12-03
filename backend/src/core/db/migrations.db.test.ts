import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { eq, sql } from 'drizzle-orm';
import type { SQL } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import pg from 'pg';
import { describe, expect, it } from 'vitest';
import { expectPgError, insertUser } from '../../../tests/helpers/db-fixtures.js';
import { SCHEMA_TABLES, useTestDb } from '../../../tests/setup/db.js';
import { MIGRATIONS_DIR } from '../../../tests/setup/postgres.js';
import { PG_ERROR } from './errors.js';
import { auditLog } from './schema/audit.js';

const t = useTestDb();

async function rows<T>(query: SQL): Promise<T[]> {
  const result = await t.db.execute(query);
  return result.rows as T[];
}

async function appliedCount(): Promise<number> {
  const [row] = await rows<{ n: number }>(
    sql`select count(*)::int as n from drizzle.__drizzle_migrations`,
  );
  return row!.n;
}

describe('migrations', () => {
  it('create every schema table and enable citext and pgcrypto', async () => {
    const tables = await rows<{ table_name: string }>(
      sql`select table_name from information_schema.tables where table_schema = 'public'`,
    );
    expect(tables.map((row) => row.table_name).sort()).toEqual([...SCHEMA_TABLES].sort());

    const extensions = await rows<{ extname: string }>(sql`select extname from pg_extension`);
    expect(extensions.map((row) => row.extname)).toEqual(
      expect.arrayContaining(['citext', 'pgcrypto']),
    );
  });

  it('apply every journal entry and are a no-op the second time', async () => {
    const journal = JSON.parse(
      await readFile(join(MIGRATIONS_DIR, 'meta', '_journal.json'), 'utf8'),
    ) as { entries: unknown[] };
    expect(await appliedCount()).toBe(journal.entries.length);

    const pool = new pg.Pool({ connectionString: t.url, max: 1 });
    try {
      await migrate(drizzle(pool), { migrationsFolder: MIGRATIONS_DIR });
    } finally {
      await pool.end();
    }
    expect(await appliedCount()).toBe(journal.entries.length);
  });
});

describe('audit_log', () => {
  it('accepts inserts and rejects update, delete and truncate', async () => {
    const actor = await insertUser(t.db, { role: 'admin' });
    const [entry] = await t.db
      .insert(auditLog)
      .values({ actorId: actor.id, action: 'pro_code.create', entity: 'pro_code', after: { n: 1 } })
      .returning();

    await expectPgError(
      t.db.update(auditLog).set({ action: 'tampered' }).where(eq(auditLog.id, entry!.id)),
      PG_ERROR.raiseException,
    );
    await expectPgError(
      t.db.delete(auditLog).where(eq(auditLog.id, entry!.id)),
      PG_ERROR.raiseException,
    );
    await expectPgError(t.db.execute(sql`truncate table audit_log`), PG_ERROR.raiseException);

    const all = await t.db.select().from(auditLog);
    expect(all).toHaveLength(1);
    expect(all[0]!.action).toBe('pro_code.create');
  });
});
