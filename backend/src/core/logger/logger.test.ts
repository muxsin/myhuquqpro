import { describe, expect, it } from 'vitest';
import { captureLogger } from '../../../tests/helpers/capture-logger.js';
import { createLogger, loggerOptions } from './logger.js';

describe('logger', () => {
  it('redacts cookies, tokens, passwords and codes', () => {
    const { logger, raw, lines } = captureLogger();
    logger.info(
      {
        req: { headers: { cookie: 'mhp_session=abc', authorization: 'Bearer xyz' } },
        res: { headers: { 'set-cookie': 'mhp_session=def' } },
        body: { password: 'hunter2', code: 'PRO-1234', email: 'a@b.uz' },
        session: { accessToken: 'at', refreshToken: 'rt', token: 'tk' },
      },
      'sensitive',
    );
    const output = raw.join('');
    for (const secret of ['abc', 'xyz', 'def', 'hunter2', 'PRO-1234', '"at"', '"rt"', '"tk"']) {
      expect(output).not.toContain(secret);
    }
    expect(output).toContain('a@b.uz');
    expect(output).toContain('[redacted]');
    expect(lines[0]?.msg).toBe('sensitive');
  });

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
