import { describe, expect, it } from 'vitest';
import {
  ACCESS_TOKEN_TTL_MINUTES_DEFAULT,
  DEFAULT_APP_URL,
  DEV_JWT_ACCESS_SECRET,
  REFRESH_TOKEN_TTL_DAYS_DEFAULT,
  SMTP_DEFAULT_PORT,
} from './constants.js';
import { EnvError, parseEnv } from './env.js';

const DATABASE_URL = 'postgres://127.0.0.1:5432/mhp';
const PROD_JWT_SECRET = 'a'.repeat(32);
const PROD_BASE = {
  DATABASE_URL,
  NODE_ENV: 'production',
  TRUST_PROXY: '1',
  JWT_ACCESS_SECRET: PROD_JWT_SECRET,
  APP_URL: 'https://myhuquqpro.uz',
} as const;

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
      JWT_ACCESS_SECRET: DEV_JWT_ACCESS_SECRET,
      ACCESS_TOKEN_TTL_MINUTES: ACCESS_TOKEN_TTL_MINUTES_DEFAULT,
      REFRESH_TOKEN_TTL_DAYS: REFRESH_TOKEN_TTL_DAYS_DEFAULT,
      COOKIE_SECURE: false,
      SMTP_PORT: SMTP_DEFAULT_PORT,
      APP_URL: DEFAULT_APP_URL,
    });
  });

  it('coerces numbers, booleans, and keeps valid urls', () => {
    const env = parseEnv({
      NODE_ENV: 'production',
      PORT: '8080',
      API_HOST: '0.0.0.0',
      DATABASE_URL: 'postgres://127.0.0.1:5432/mhp',
      REDIS_URL: 'redis://127.0.0.1:6379',
      TRUST_PROXY: '1',
      LOG_LEVEL: 'warn',
      RATE_LIMIT_PER_MINUTE: '60',
      JWT_ACCESS_SECRET: PROD_JWT_SECRET,
      ACCESS_TOKEN_TTL_MINUTES: '10',
      REFRESH_TOKEN_TTL_DAYS: '14',
      COOKIE_SECURE: 'true',
      GOOGLE_CLIENT_ID: 'client-123.apps.googleusercontent.com',
      SMTP_HOST: 'smtp.example.uz',
      SMTP_PORT: '465',
      SMTP_USER: 'mailer',
      SMTP_PASSWORD: 'smtp-secret-value',
      MAIL_FROM: 'MyHuquqPro <no-reply@myhuquqpro.uz>',
      APP_URL: 'https://myhuquqpro.uz/',
      REVALIDATE_URL: 'http://127.0.0.1:3000/api/revalidate',
      REVALIDATE_SECRET: '  revalidate-secret-16  ',
      OWNER_EMAIL: 'owner@myhuquqpro.uz',
      OWNER_PASSWORD: 'strong-password-123',
    });
    expect(env.PORT).toBe(8080);
    expect(env.TRUST_PROXY).toBe(1);
    expect(env.RATE_LIMIT_PER_MINUTE).toBe(60);
    expect(env.REDIS_URL).toBe('redis://127.0.0.1:6379');
    expect(env.DATABASE_URL).toBe('postgres://127.0.0.1:5432/mhp');
    expect(env.JWT_ACCESS_SECRET).toBe(PROD_JWT_SECRET);
    expect(env.ACCESS_TOKEN_TTL_MINUTES).toBe(10);
    expect(env.REFRESH_TOKEN_TTL_DAYS).toBe(14);
    expect(env.COOKIE_SECURE).toBe(true);
    expect(env.GOOGLE_CLIENT_ID).toBe('client-123.apps.googleusercontent.com');
    expect(env.SMTP_HOST).toBe('smtp.example.uz');
    expect(env.SMTP_PORT).toBe(465);
    expect(env.SMTP_USER).toBe('mailer');
    expect(env.SMTP_PASSWORD).toBe('smtp-secret-value');
    expect(env.MAIL_FROM).toBe('MyHuquqPro <no-reply@myhuquqpro.uz>');
    expect(env.APP_URL).toBe('https://myhuquqpro.uz');
    expect(env.REVALIDATE_URL).toBe('http://127.0.0.1:3000/api/revalidate');
    expect(env.REVALIDATE_SECRET).toBe('revalidate-secret-16');
    expect(env.OWNER_EMAIL).toBe('owner@myhuquqpro.uz');
    expect(env.OWNER_PASSWORD).toBe('strong-password-123');
  });

  it('treats empty optional vars as unset and applies defaults', () => {
    const env = parseEnv({
      DATABASE_URL,
      REDIS_URL: '',
      JWT_ACCESS_SECRET: '',
      ACCESS_TOKEN_TTL_MINUTES: '',
      REFRESH_TOKEN_TTL_DAYS: '',
      COOKIE_SECURE: '',
      GOOGLE_CLIENT_ID: '',
      SMTP_HOST: '',
      SMTP_PORT: '',
      SMTP_USER: '',
      SMTP_PASSWORD: '',
      MAIL_FROM: '',
      APP_URL: '',
      REVALIDATE_URL: '',
      REVALIDATE_SECRET: '',
      OWNER_EMAIL: '',
      OWNER_PASSWORD: '',
    });
    expect(env.REDIS_URL).toBeUndefined();
    expect(env.JWT_ACCESS_SECRET).toBe(DEV_JWT_ACCESS_SECRET);
    expect(env.ACCESS_TOKEN_TTL_MINUTES).toBe(15);
    expect(env.REFRESH_TOKEN_TTL_DAYS).toBe(30);
    expect(env.COOKIE_SECURE).toBe(false);
    expect(env.SMTP_PORT).toBe(587);
    expect(env.APP_URL).toBe('http://localhost:3000');
    expect(env.REVALIDATE_URL).toBeUndefined();
    expect(env.REVALIDATE_SECRET).toBeUndefined();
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
    const error = errorOf({
      REDIS_URL: secretHost,
      DATABASE_URL: 'mysql://hunter2.example/x',
      JWT_ACCESS_SECRET: 'too-short-secret-leak',
      OWNER_PASSWORD: 'short',
    });
    expect(error.variables).toEqual([
      'DATABASE_URL',
      'JWT_ACCESS_SECRET',
      'OWNER_PASSWORD',
      'REDIS_URL',
    ]);
    expect(error.message).not.toContain('s3cret');
    expect(error.message).not.toContain('hunter2');
    expect(error.message).not.toContain('too-short-secret-leak');
    expect(JSON.stringify(error)).not.toContain('s3cret');
  });

  it('requires TRUST_PROXY, JWT_ACCESS_SECRET and APP_URL in production', () => {
    const error = errorOf({ NODE_ENV: 'production' });
    expect(error.variables).toEqual(['APP_URL', 'JWT_ACCESS_SECRET', 'TRUST_PROXY']);
    expect(
      errorOf({
        ...PROD_BASE,
        TRUST_PROXY: '',
      }).variables,
    ).toEqual(['TRUST_PROXY']);
    expect(
      errorOf({
        ...PROD_BASE,
        JWT_ACCESS_SECRET: '',
      }).variables,
    ).toEqual(['JWT_ACCESS_SECRET']);
    expect(
      errorOf({
        ...PROD_BASE,
        JWT_ACCESS_SECRET: DEV_JWT_ACCESS_SECRET,
      }).variables,
    ).toEqual(['JWT_ACCESS_SECRET']);
    expect(
      errorOf({
        ...PROD_BASE,
        APP_URL: '',
      }).variables,
    ).toEqual(['APP_URL']);
  });

  it('defaults COOKIE_SECURE to true in production and allows explicit override', () => {
    expect(parseEnv(PROD_BASE).COOKIE_SECURE).toBe(true);
    expect(parseEnv({ ...PROD_BASE, COOKIE_SECURE: 'false' }).COOKIE_SECURE).toBe(false);
    expect(parseEnv({ ...PROD_BASE, COOKIE_SECURE: '0' }).COOKIE_SECURE).toBe(false);
    expect(parseEnv({ DATABASE_URL, COOKIE_SECURE: '1' }).COOKIE_SECURE).toBe(true);
    expect(errorOf({ COOKIE_SECURE: 'yes' }).variables).toEqual(['COOKIE_SECURE']);
  });

  it('accepts an explicit zero TRUST_PROXY in production', () => {
    expect(parseEnv({ ...PROD_BASE, TRUST_PROXY: '0' }).TRUST_PROXY).toBe(0);
  });

  it('reports a missing production TRUST_PROXY together with other invalid variables', () => {
    expect(
      errorOf({
        NODE_ENV: 'production',
        PORT: 'abc',
        JWT_ACCESS_SECRET: PROD_JWT_SECRET,
        APP_URL: 'https://myhuquqpro.uz',
      }).variables,
    ).toEqual(['PORT', 'TRUST_PROXY']);
  });

  it('defaults TRUST_PROXY to 0 outside production', () => {
    expect(parseEnv({ DATABASE_URL, NODE_ENV: 'test' }).TRUST_PROXY).toBe(0);
  });

  it('validates SMTP pairing and MAIL_FROM header safety', () => {
    expect(errorOf({ SMTP_HOST: 'smtp.example.uz' }).variables).toEqual(['MAIL_FROM']);
    expect(errorOf({ SMTP_USER: 'user' }).variables).toEqual(['SMTP_PASSWORD']);
    expect(errorOf({ SMTP_PASSWORD: 'pass' }).variables).toEqual(['SMTP_USER']);
    expect(errorOf({ MAIL_FROM: 'a@b.uz\r\nBcc: evil@x.uz' }).variables).toEqual(['MAIL_FROM']);
    expect(errorOf({ MAIL_FROM: 'not-an-email' }).variables).toEqual(['MAIL_FROM']);
  });

  it('rejects invalid numbers, short secrets, bad owner email/password, and whitespace host', () => {
    expect(errorOf({ PORT: '40.5' }).variables).toEqual(['PORT']);
    expect(errorOf({ TRUST_PROXY: '-1' }).variables).toEqual(['TRUST_PROXY']);
    expect(errorOf({ RATE_LIMIT_PER_MINUTE: '0' }).variables).toEqual(['RATE_LIMIT_PER_MINUTE']);
    expect(errorOf({ API_HOST: '   ' }).variables).toEqual(['API_HOST']);
    expect(errorOf({ JWT_ACCESS_SECRET: 'a'.repeat(31) }).variables).toEqual(['JWT_ACCESS_SECRET']);
    expect(errorOf({ ACCESS_TOKEN_TTL_MINUTES: '0' }).variables).toEqual([
      'ACCESS_TOKEN_TTL_MINUTES',
    ]);
    expect(errorOf({ REFRESH_TOKEN_TTL_DAYS: '0' }).variables).toEqual(['REFRESH_TOKEN_TTL_DAYS']);
    expect(errorOf({ OWNER_EMAIL: 'bad-email' }).variables).toEqual(['OWNER_EMAIL']);
    expect(errorOf({ OWNER_PASSWORD: '1234567' }).variables).toEqual(['OWNER_PASSWORD']);
  });

  it('validates REVALIDATE_URL and REVALIDATE_SECRET pairing, format, and secret redaction', () => {
    expect(parseEnv(PROD_BASE).REVALIDATE_URL).toBeUndefined();
    expect(parseEnv(PROD_BASE).REVALIDATE_SECRET).toBeUndefined();

    expect(errorOf({ REVALIDATE_URL: 'https://myhuquqpro.uz/api/revalidate' }).variables).toEqual([
      'REVALIDATE_SECRET',
    ]);
    expect(errorOf({ REVALIDATE_SECRET: 'a'.repeat(16) }).variables).toEqual(['REVALIDATE_URL']);
    expect(
      errorOf({
        REVALIDATE_URL: 'ftp://myhuquqpro.uz/api/revalidate',
        REVALIDATE_SECRET: 'a'.repeat(16),
      }).variables,
    ).toEqual(['REVALIDATE_URL']);

    const shortSecretError = errorOf({
      REVALIDATE_URL: 'https://myhuquqpro.uz/api/revalidate',
      REVALIDATE_SECRET: '   short-secret   ',
    });
    expect(shortSecretError.variables).toEqual(['REVALIDATE_SECRET']);
    expect(shortSecretError.message).not.toContain('short-secret');
  });
});
