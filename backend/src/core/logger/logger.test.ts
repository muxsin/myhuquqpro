import { describe, expect, it } from 'vitest';
import { captureLogger } from '../../../tests/helpers/capture-logger.js';
import { LOG_SENSITIVE_FIELDS } from '../config/constants.js';
import { createLogger, loggerOptions, serializeRequest } from './logger.js';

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

  it.each(['cookie', 'authorization', 'x-revalidate-secret'])(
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
