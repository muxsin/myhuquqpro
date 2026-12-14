import { describe, expect, it } from 'vitest';
import { EnvError } from './env.js';
import { parseMigrateEnv } from './migrate-env.js';

const DATABASE_URL = 'postgres://mhp@127.0.0.1:5432/mhp';
const SOCKET_URL = 'postgresql:///myhuquqpro?host=/var/run/postgresql&user=myhuquqpro_owner';

function errorOf(source: Record<string, string | undefined>): EnvError {
  try {
    parseMigrateEnv(source);
  } catch (error) {
    if (error instanceof EnvError) return error;
    throw error;
  }
  throw new Error('expected parseMigrateEnv to throw');
}

describe('parseMigrateEnv', () => {
  it('falls back to DATABASE_URL outside production', () => {
    expect(parseMigrateEnv({ DATABASE_URL })).toEqual({
      NODE_ENV: 'development',
      LOG_LEVEL: 'info',
      url: DATABASE_URL,
    });
    expect(parseMigrateEnv({ NODE_ENV: 'test', DATABASE_URL }).url).toBe(DATABASE_URL);
  });

  it('prefers MIGRATION_DATABASE_URL over DATABASE_URL', () => {
    expect(parseMigrateEnv({ DATABASE_URL, MIGRATION_DATABASE_URL: SOCKET_URL }).url).toBe(
      SOCKET_URL,
    );
  });

  it('accepts the owner socket url in production without app secrets', () => {
    expect(
      parseMigrateEnv({
        NODE_ENV: 'production',
        LOG_LEVEL: 'warn',
        MIGRATION_DATABASE_URL: SOCKET_URL,
      }),
    ).toEqual({ NODE_ENV: 'production', LOG_LEVEL: 'warn', url: SOCKET_URL });
  });

  it('requires MIGRATION_DATABASE_URL in production even with DATABASE_URL', () => {
    expect(errorOf({ NODE_ENV: 'production', DATABASE_URL }).variables).toEqual([
      'MIGRATION_DATABASE_URL',
    ]);
    const error = errorOf({ NODE_ENV: 'production', MIGRATION_DATABASE_URL: '' });
    expect(error.variables).toEqual(['MIGRATION_DATABASE_URL']);
    expect(error.message).toContain('MIGRATION_DATABASE_URL');
  });

  it('treats empty strings as unset', () => {
    expect(parseMigrateEnv({ DATABASE_URL, MIGRATION_DATABASE_URL: '' }).url).toBe(DATABASE_URL);
    expect(errorOf({ DATABASE_URL: '', MIGRATION_DATABASE_URL: '' }).variables).toEqual([
      'MIGRATION_DATABASE_URL',
    ]);
    expect(errorOf({}).variables).toEqual(['MIGRATION_DATABASE_URL']);
  });

  it('rejects non-postgres urls and bad enums by name', () => {
    expect(errorOf({ DATABASE_URL: 'mysql://127.0.0.1/mhp' }).variables).toEqual(['DATABASE_URL']);
    expect(
      errorOf({ DATABASE_URL, MIGRATION_DATABASE_URL: 'https://example.com' }).variables,
    ).toEqual(['MIGRATION_DATABASE_URL']);
    expect(errorOf({ DATABASE_URL, NODE_ENV: 'staging', LOG_LEVEL: 'loud' }).variables).toEqual([
      'LOG_LEVEL',
      'NODE_ENV',
    ]);
  });
});
