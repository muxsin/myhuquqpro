import { defineConfig } from 'drizzle-kit';

export default defineConfig({
  dialect: 'postgresql',
  schema: './src/core/db/schema/*.ts',
  out: './src/core/db/migrations',
  dbCredentials: { url: process.env['DATABASE_URL'] ?? '' },
  casing: 'snake_case',
  strict: true,
  verbose: true,
});
