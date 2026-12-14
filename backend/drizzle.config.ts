import { defineConfig } from 'drizzle-kit';

const url =
  [process.env['MIGRATION_DATABASE_URL'], process.env['DATABASE_URL']].find(
    (value) => value !== undefined && value !== '',
  ) ?? '';

export default defineConfig({
  dialect: 'postgresql',
  schema: './src/core/db/schema/*.ts',
  out: './src/core/db/migrations',
  dbCredentials: { url },
  casing: 'snake_case',
  strict: true,
  verbose: true,
});
