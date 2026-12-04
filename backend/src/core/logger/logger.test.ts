import { DrizzleQueryError } from 'drizzle-orm';
import pg from 'pg';
import { pino } from 'pino';
import { describe, expect, it } from 'vitest';
import { captureLogger } from '../../../tests/helpers/capture-logger.js';
import { LOG_SENSITIVE_FIELDS } from '../config/constants.js';
import { AppError } from '../http/app-error.js';
import { createLogger, loggerOptions, serializeError, serializeRequest } from './logger.js';

const SECRET = 'sensitive-value-123';

function logged(object: Record<string, unknown>): string {
  const { logger, raw } = captureLogger();
  logger.info(object, 'entry');
  return raw.join('');
}

describe('logger redaction', () => {
  it.each(LOG_SENSITIVE_FIELDS)('redacts req.body.%s', (field) => {
    const output = logged({ req: { body: { [field]: SECRET, email: 'a@b.uz' } } });
    expect(output).not.toContain(SECRET);
    expect(output).toContain('a@b.uz');
  });

  it.each(LOG_SENSITIVE_FIELDS)('redacts body.%s', (field) => {
    expect(logged({ body: { [field]: SECRET } })).not.toContain(SECRET);
  });

  it.each(LOG_SENSITIVE_FIELDS)('redacts nested body fields named %s', (field) => {
    expect(logged({ body: { user: { [field]: SECRET } } })).not.toContain(SECRET);
    expect(logged({ req: { body: { input: { [field]: SECRET } } } })).not.toContain(SECRET);
  });

  it.each(LOG_SENSITIVE_FIELDS.filter((field) => field !== 'code'))(
    'redacts a top-level %s',
    (field) => {
      expect(logged({ [field]: SECRET })).not.toContain(SECRET);
    },
  );

  it.each(['cookie', 'authorization', 'referer', 'x-revalidate-secret'])(
    'redacts the %s request header',
    (header) => {
      expect(logged({ req: { headers: { [header]: SECRET } } })).not.toContain(SECRET);
      expect(logged({ headers: { [header]: SECRET } })).not.toContain(SECRET);
    },
  );

  it('redacts set-cookie and parsed cookies', () => {
    expect(logged({ res: { headers: { 'set-cookie': SECRET } } })).not.toContain(SECRET);
    expect(logged({ req: { cookies: { mhp_session: SECRET } } })).not.toContain(SECRET);
    expect(logged({ cookies: { mhp_session: SECRET } })).not.toContain(SECRET);
  });

  it('keeps error codes such as ECONNREFUSED', () => {
    const error = Object.assign(new Error('connect failed'), { code: 'ECONNREFUSED' });
    const { logger, lines } = captureLogger();
    logger.error({ err: error }, 'failed');
    expect(lines[0]?.['err']).toMatchObject({ code: 'ECONNREFUSED' });
  });
});

describe('error serializer', () => {
  const EMAIL = 'leak@example.uz';
  const HASH = '$argon2id$v=19$m=65536$leakedhash';
  const TOKEN = 'refresh-token-leak-value';

  function queryError(): DrizzleQueryError {
    const cause = new pg.DatabaseError(
      'duplicate key value violates unique constraint "users_email_key"',
      0,
      'error',
    );
    cause.code = '23505';
    cause.constraint = 'users_email_key';
    cause.detail = `Key (email)=(${EMAIL}) already exists.`;
    return new DrizzleQueryError(
      'insert into "users" ("email", "password_hash", "token") values ($1, $2, $3)',
      [EMAIL, HASH, TOKEN],
      cause,
    );
  }

  function expectClean(output: string) {
    for (const leaked of [EMAIL, HASH, TOKEN, 'params:', 'already exists', '"detail"']) {
      expect(output).not.toContain(leaked);
    }
  }

  it('drops bound params, the query field and pg detail from a logged query error', () => {
    const { logger, lines, raw } = captureLogger();
    logger.error({ err: queryError() }, 'failed');
    expectClean(raw.join(''));
    const err = lines[0]?.['err'] as Record<string, unknown>;
    expect(err).not.toHaveProperty('query');
    expect(err).not.toHaveProperty('params');
    expect(err['type']).toBe('DrizzleQueryError');
    expect(err['message']).toBe(
      'Failed query: insert into "users" ("email", "password_hash", "token") values ($1, $2, $3)',
    );
    expect(err['stack']).toMatch(/^DrizzleQueryError: Failed query: .*\n\s+at /);
    expect(err['cause']).toMatchObject({
      type: 'DatabaseError',
      code: '23505',
      constraint: 'users_email_key',
      message: 'duplicate key value violates unique constraint "users_email_key"',
    });
    expect(err['cause']).not.toHaveProperty('detail');
  });

  it('cleans the default message when no message is given', () => {
    const { logger, lines, raw } = captureLogger();
    logger.error(queryError());
    logger.error({ err: queryError() });
    expectClean(raw.join(''));
    expect(lines.map((line) => line.msg)).toEqual([
      expect.stringMatching(/^Failed query: insert into "users"/),
      expect.stringMatching(/^Failed query: insert into "users"/),
    ]);
  });

  it('keeps an explicit message and format arguments', () => {
    const { logger, lines } = captureLogger();
    logger.error({ err: new Error('x') }, 'failed %s', 'twice');
    logger.error({ err: new Error('x'), msg: 'own' });
    expect(lines.map((line) => line.msg)).toEqual(['failed twice', 'own']);
  });

  it('cleans an error already passed through the std serializer, as pino-http does', () => {
    const serialized = serializeError(pino.stdSerializers.err(queryError()));
    expectClean(JSON.stringify(serialized));
    expect(serialized).toMatchObject({ type: 'DrizzleQueryError', cause: { code: '23505' } });
  });

  it('keeps the status and code of an app error and drops its details', () => {
    const error = new AppError('CONFLICT', 'taken', { email: EMAIL });
    const serialized = serializeError(error);
    expect(serialized).toMatchObject({ type: 'AppError', code: 'CONFLICT', status: 409 });
    expect(JSON.stringify(serialized)).not.toContain(EMAIL);
  });

  it('serializes aggregate errors and passes non-errors through', () => {
    const inner = Object.assign(new Error('connect ECONNREFUSED'), { code: 'ECONNREFUSED' });
    expect(serializeError(new AggregateError([inner], 'all failed'))).toMatchObject({
      type: 'AggregateError',
      errors: [{ code: 'ECONNREFUSED' }],
    });
    expect(serializeError('plain')).toBe('plain');
  });
});

describe('serializeRequest', () => {
  it('logs the path without the query string', () => {
    expect(
      serializeRequest({
        id: 'r1',
        method: 'GET',
        url: '/api/auth/reset?token=abc&email=a@b.uz',
        headers: { host: 'x' },
        remoteAddress: '127.0.0.1',
      }),
    ).toEqual({
      id: 'r1',
      method: 'GET',
      path: '/api/auth/reset',
      headers: { host: 'x' },
      remoteAddress: '127.0.0.1',
    });
  });

  it('handles a missing url', () => {
    expect(serializeRequest({ id: 1, method: 'GET', url: undefined, headers: {} }).path).toBe(
      undefined,
    );
  });
});

describe('logger', () => {
  it('uses iso timestamps and no pid or hostname', () => {
    const { logger, lines } = captureLogger();
    logger.info('hello');
    const line = lines[0]!;
    expect(line).not.toHaveProperty('pid');
    expect(line).not.toHaveProperty('hostname');
    expect(typeof line['time']).toBe('string');
  });

  it('pretty prints only when asked', () => {
    expect(loggerOptions({ level: 'info', pretty: true }).transport).toMatchObject({
      target: 'pino-pretty',
    });
    expect(loggerOptions({ level: 'info', pretty: false }).transport).toBeUndefined();
  });

  it('respects the level', () => {
    const logger = createLogger({ level: 'silent', pretty: false });
    expect(logger.level).toBe('silent');
    expect(logger.isLevelEnabled('error')).toBe(false);
  });
});
