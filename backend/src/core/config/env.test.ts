import { describe, expect, it } from 'vitest';
import { EnvError, parseEnv } from './env.js';

const DATABASE_URL = 'postgres://127.0.0.1:5432/mhp';

function errorOf(source: Record<string, string | undefined>): EnvError {
  try {
    parseEnv({ DATABASE_URL, ...source });
  } catch (error) {
    if (error instanceof EnvError) return error;
    throw error;
  }
  throw new Error('expected parseEnv to throw');
}

describe('parseEnv', () => {
  it('applies defaults for an empty environment', () => {
    expect(parseEnv({ DATABASE_URL })).toEqual({
      DATABASE_URL,
      NODE_ENV: 'development',
      PORT: 4000,
      API_HOST: '127.0.0.1',
      TRUST_PROXY: 0,
      LOG_LEVEL: 'info',
      RATE_LIMIT_PER_MINUTE: 120,
    });
  });

  it('coerces numbers and keeps valid urls', () => {
    const env = parseEnv({
      NODE_ENV: 'production',
      PORT: '8080',
      API_HOST: '0.0.0.0',
      DATABASE_URL: 'postgres://127.0.0.1:5432/mhp',
      REDIS_URL: 'redis://127.0.0.1:6379',
      TRUST_PROXY: '1',
      LOG_LEVEL: 'warn',
      RATE_LIMIT_PER_MINUTE: '60',
    });
    expect(env.PORT).toBe(8080);
    expect(env.TRUST_PROXY).toBe(1);
    expect(env.RATE_LIMIT_PER_MINUTE).toBe(60);
    expect(env.REDIS_URL).toBe('redis://127.0.0.1:6379');
    expect(env.DATABASE_URL).toBe('postgres://127.0.0.1:5432/mhp');
  });

  it('treats an empty redis url as unset', () => {
    expect(parseEnv({ REDIS_URL: '', DATABASE_URL }).REDIS_URL).toBeUndefined();
  });

  it('requires DATABASE_URL', () => {
    expect(errorOf({ DATABASE_URL: undefined }).variables).toEqual(['DATABASE_URL']);
    expect(errorOf({ DATABASE_URL: '' }).variables).toEqual(['DATABASE_URL']);
  });

  it('reports every invalid variable by name, sorted', () => {
    const error = errorOf({ PORT: '99999', NODE_ENV: 'staging', LOG_LEVEL: 'loud' });
    expect(error.variables).toEqual(['LOG_LEVEL', 'NODE_ENV', 'PORT']);
    expect(error.message).toBe('Invalid environment variables: LOG_LEVEL, NODE_ENV, PORT');
  });

  it('never includes the values in the error', () => {
    const secretHost = 'http://user:s3cret-value@leak.example';
    const error = errorOf({ REDIS_URL: secretHost, DATABASE_URL: 'mysql://hunter2.example/x' });
    expect(error.variables).toEqual(['DATABASE_URL', 'REDIS_URL']);
    expect(error.message).not.toContain('s3cret');
    expect(error.message).not.toContain('hunter2');
    expect(JSON.stringify(error)).not.toContain('s3cret');
  });

  it('requires TRUST_PROXY to be set explicitly in production', () => {
    const error = errorOf({ NODE_ENV: 'production' });
    expect(error.variables).toEqual(['TRUST_PROXY']);
    expect(error.message).toBe('Invalid environment variables: TRUST_PROXY');
    expect(errorOf({ NODE_ENV: 'production', TRUST_PROXY: '' }).variables).toEqual(['TRUST_PROXY']);
  });

  it('accepts an explicit zero TRUST_PROXY in production', () => {
    expect(parseEnv({ DATABASE_URL, NODE_ENV: 'production', TRUST_PROXY: '0' }).TRUST_PROXY).toBe(
      0,
    );
  });

  it('reports a missing production TRUST_PROXY together with other invalid variables', () => {
    expect(errorOf({ NODE_ENV: 'production', PORT: 'abc' }).variables).toEqual([
      'PORT',
      'TRUST_PROXY',
    ]);
  });

  it('defaults TRUST_PROXY to 0 outside production', () => {
    expect(parseEnv({ DATABASE_URL, NODE_ENV: 'test' }).TRUST_PROXY).toBe(0);
  });

  it('rejects non-integer and out-of-range numbers', () => {
    expect(errorOf({ PORT: '40.5' }).variables).toEqual(['PORT']);
    expect(errorOf({ TRUST_PROXY: '-1' }).variables).toEqual(['TRUST_PROXY']);
    expect(errorOf({ RATE_LIMIT_PER_MINUTE: '0' }).variables).toEqual(['RATE_LIMIT_PER_MINUTE']);
    expect(errorOf({ API_HOST: '   ' }).variables).toEqual(['API_HOST']);
  });
});
