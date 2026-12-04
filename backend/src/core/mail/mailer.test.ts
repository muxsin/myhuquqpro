import nodemailer from 'nodemailer';
import { describe, expect, it, vi } from 'vitest';
import { captureLogger } from '../../../tests/helpers/capture-logger.js';
import { DEFAULT_MAIL_FROM } from '../config/constants.js';
import { createMailer, createMemoryMailTransport } from './mailer.js';

const baseEnv = {
  NODE_ENV: 'test' as const,
  SMTP_HOST: undefined,
  SMTP_PORT: 587,
  SMTP_USER: undefined,
  SMTP_PASSWORD: undefined,
  MAIL_FROM: undefined,
};

describe('createMailer', () => {
  it('sends password reset email through an injected memory transport without leaking token in logs', async () => {
    const { logger, raw } = captureLogger();
    const transport = createMemoryMailTransport();
    const mailer = createMailer({
      env: { ...baseEnv, MAIL_FROM: 'MyHuquqPro <no-reply@myhuquqpro.uz>' },
      logger,
      transport,
    });

    await mailer.sendPasswordReset({
      to: 'ali@example.uz',
      locale: 'uz',
      resetUrl: 'https://myhuquqpro.uz/parol-tiklash?token=secret-reset-tok',
    });

    expect(transport.sent).toHaveLength(1);
    expect(transport.sent[0]).toMatchObject({
      from: 'MyHuquqPro <no-reply@myhuquqpro.uz>',
      to: 'ali@example.uz',
      subject: 'MyHuquqPro — parolni tiklash',
    });
    expect(transport.sent[0]!.text).toContain('secret-reset-tok');
    expect(raw.join('')).not.toContain('secret-reset-tok');

    transport.clear();
    expect(transport.sent).toHaveLength(0);
    mailer.close();
  });

  it('uses local non-network json transport in development/test when SMTP_HOST is unset', async () => {
    const { logger, lines, raw } = captureLogger();
    const mailer = createMailer({ env: baseEnv, logger });
    await mailer.sendPasswordReset({
      to: 'ali@example.uz',
      locale: 'en',
      resetUrl: 'https://myhuquqpro.uz/reset?token=dev-secret-tok',
    });
    expect(lines.some((l) => l.msg === 'mail rendered in local mode')).toBe(true);
    expect(raw.join('')).not.toContain('dev-secret-tok');
    mailer.close();
  });

  it('builds an SMTP transporter when SMTP_HOST and MAIL_FROM are provided', () => {
    const spy = vi.spyOn(nodemailer, 'createTransport');
    const close = vi.fn();
    spy.mockReturnValue({ sendMail: vi.fn(), close } as unknown as ReturnType<
      typeof nodemailer.createTransport
    >);

    const mailer = createMailer({
      env: {
        NODE_ENV: 'production',
        SMTP_HOST: 'smtp.example.uz',
        SMTP_PORT: 465,
        SMTP_USER: 'mailer',
        SMTP_PASSWORD: 'pw',
        MAIL_FROM: 'no-reply@myhuquqpro.uz',
      },
      logger: captureLogger('warn').logger,
    });

    expect(spy).toHaveBeenCalledWith(
      expect.objectContaining({
        host: 'smtp.example.uz',
        port: 465,
        secure: true,
        auth: { user: 'mailer', pass: 'pw' },
      }),
    );
    mailer.close();
    expect(close).toHaveBeenCalled();
  });

  it('throws if SMTP_HOST is provided without MAIL_FROM', () => {
    expect(() =>
      createMailer({
        env: { ...baseEnv, SMTP_HOST: 'smtp.example.uz', MAIL_FROM: undefined },
        logger: captureLogger('warn').logger,
      }),
    ).toThrow('MAIL_FROM');
  });

  it('throws 503 when sending in production without SMTP configuration', async () => {
    const { logger, lines } = captureLogger();
    const mailer = createMailer({
      env: { ...baseEnv, NODE_ENV: 'production' },
      logger,
    });

    expect(
      lines.some((l) => l.msg === 'SMTP_HOST not set in production; mail delivery disabled'),
    ).toBe(true);

    await expect(
      mailer.send({ to: 'a@b.uz', subject: 'hi', text: 'x', html: '<p>x</p>' }),
    ).rejects.toMatchObject({ code: 'SERVICE_UNAVAILABLE', status: 503 });
  });

  it('rejects email header injection in recipient or subject and defaults MAIL_FROM', async () => {
    const transport = createMemoryMailTransport();
    const mailer = createMailer({
      env: baseEnv,
      logger: captureLogger('warn').logger,
      transport,
    });

    await expect(
      mailer.send({ to: 'a@b.uz\r\nBcc: x@y.uz', subject: 'ok', text: 'x', html: 'x' }),
    ).rejects.toMatchObject({ code: 'VALIDATION_ERROR', status: 422 });
    await expect(
      mailer.send({ to: 'a@b.uz', subject: 'hi\nInjected: 1', text: 'x', html: 'x' }),
    ).rejects.toMatchObject({ code: 'VALIDATION_ERROR', status: 422 });
    await expect(
      mailer.send({ to: 'invalid-address', subject: 'hi', text: 'x', html: 'x' }),
    ).rejects.toMatchObject({ code: 'VALIDATION_ERROR', status: 422 });

    await mailer.send({ to: 'a@b.uz', subject: 'Hello', text: 'Hi', html: '<p>Hi</p>' });
    expect(transport.sent[0]!.from).toBe(DEFAULT_MAIL_FROM);
  });
});
