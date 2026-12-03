import { fileURLToPath } from 'node:url';

export const PG_IMAGE = 'postgres:18-alpine';

export const TEMPLATE_DB = 'mhp_template';

export const MIGRATIONS_DIR = fileURLToPath(
  new URL('../../src/core/db/migrations', import.meta.url),
);

export function withDatabase(url: string, database: string): string {
  const parsed = new URL(url);
  parsed.pathname = `/${database}`;
  return parsed.toString();
}

declare module 'vitest' {
  // eslint-disable-next-line @typescript-eslint/consistent-type-definitions -- declaration merging needs an interface
  export interface ProvidedContext {
    pgTemplateUrl: string;
  }
}
