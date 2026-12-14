import path from 'node:path';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import pg from 'pg';
import { EnvError } from '../config/env.js';
import { parseMigrateEnv } from '../config/migrate-env.js';
import type { MigrateEnv } from '../config/migrate-env.js';
import { createLogger } from '../logger/logger.js';

export const MIGRATIONS_FOLDER = path.join(import.meta.dirname, 'migrations');

function loadEnv(): MigrateEnv {
  try {
    return parseMigrateEnv(process.env);
  } catch (error) {
    const message = error instanceof EnvError ? error.message : 'Invalid environment';
    process.stderr.write(`${message}\n`);
    process.exit(1);
  }
}

async function main(): Promise<void> {
  const env = loadEnv();
  const logger = createLogger({ level: env.LOG_LEVEL, pretty: false });
  const pool = new pg.Pool({ connectionString: env.url, max: 1 });
  try {
    await migrate(drizzle(pool, { casing: 'snake_case' }), {
      migrationsFolder: MIGRATIONS_FOLDER,
    });
    logger.info('migrations applied');
  } catch (error) {
    logger.error({ err: error }, 'migration failed');
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
}

await main();
