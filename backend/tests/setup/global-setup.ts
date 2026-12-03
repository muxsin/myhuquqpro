import { PostgreSqlContainer } from '@testcontainers/postgresql';
import type { StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import pg from 'pg';
import type { TestProject } from 'vitest/node';
import { MIGRATIONS_DIR, PG_IMAGE, TEMPLATE_DB } from './postgres.js';

let container: StartedPostgreSqlContainer | undefined;

export async function setup(project: TestProject): Promise<void> {
  container = await new PostgreSqlContainer(PG_IMAGE).withDatabase(TEMPLATE_DB).start();
  const templateUrl = container.getConnectionUri();
  const pool = new pg.Pool({ connectionString: templateUrl, max: 1 });
  try {
    await migrate(drizzle(pool), { migrationsFolder: MIGRATIONS_DIR });
  } finally {
    await pool.end();
  }
  project.provide('pgTemplateUrl', templateUrl);
}

export async function teardown(): Promise<void> {
  await container?.stop();
  container = undefined;
}
