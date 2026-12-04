import nodemailer from 'nodemailer';
import {
  DEFAULT_MAIL_FROM,
  SMTP_CONNECTION_TIMEOUT_MS,
  SMTP_SOCKET_TIMEOUT_MS,
} from '../config/constants.js';
import type { Env } from '../config/env.js';
import { AppError } from '../http/app-error.js';
import type { Logger } from '../logger/logger.js';
import { renderPasswordResetEmail } from './templates.js';

export type MailMessage = {
  to: string;
  subject: string;
  text: string;
  html: string;
};

export type MailPayload = MailMessage & {
  from: string;
};

export type MailTransport = {
  sendMail(message: MailPayload): Promise<unknown>;
  close?: () => void;
};

export type MemoryMailTransport = MailTransport & {
  readonly sent: MailPayload[];
  clear: () => void;
};

export type MailerDeps = {
  env: Pick<
    Env,
    'NODE_ENV' | 'SMTP_HOST' | 'SMTP_PORT' | 'SMTP_USER' | 'SMTP_PASSWORD' | 'MAIL_FROM'
  >;
  logger: Logger;
  transport?: MailTransport | undefined;
};

export type Mailer = {
  send(message: MailMessage): Promise<void>;
  sendPasswordReset(input: {
    to: string;
    locale: string;
    resetUrl: string;
    ttlMinutes?: number | undefined;
  }): Promise<void>;
  close(): void;
};

export function createMemoryMailTransport(): MemoryMailTransport {
  const sent: MailPayload[] = [];
  return {
    sent,
    sendMail: (message) => {
      sent.push(message);
      return Promise.resolve({ messageId: `mem-${sent.length}` });
    },
    clear: () => {
      sent.length = 0;
    },
  };
}

function assertValidHeaders(message: MailMessage): void {
  if (/[\r\n]/.test(message.to) || /[\r\n]/.test(message.subject) || !message.to.includes('@')) {
    throw new AppError('VALIDATION_ERROR', 'Invalid email recipient or subject');
  }
}

function resolveTransport(deps: MailerDeps): MailTransport | null {
  if (deps.transport) return deps.transport;

  const { env, logger } = deps;
  if (env.SMTP_HOST) {
    if (!env.MAIL_FROM) {
      throw new Error('MAIL_FROM is required when SMTP_HOST is set');
    }
    return nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      secure: env.SMTP_PORT === 465,
      connectionTimeout: SMTP_CONNECTION_TIMEOUT_MS,
      greetingTimeout: SMTP_CONNECTION_TIMEOUT_MS,
      socketTimeout: SMTP_SOCKET_TIMEOUT_MS,
      ...(env.SMTP_USER !== undefined && env.SMTP_PASSWORD !== undefined
        ? { auth: { user: env.SMTP_USER, pass: env.SMTP_PASSWORD } }
        : {}),
    });
  }

  if (env.NODE_ENV === 'production') {
    logger.warn('SMTP_HOST not set in production; mail delivery disabled');
    return null;
  }

  return nodemailer.createTransport({ jsonTransport: true });
}

export function createMailer(deps: MailerDeps): Mailer {
  const from = deps.env.MAIL_FROM ?? DEFAULT_MAIL_FROM;
  const transport = resolveTransport(deps);
  const isDevFallback =
    !deps.transport && !deps.env.SMTP_HOST && deps.env.NODE_ENV !== 'production';

  const send: Mailer['send'] = async (message) => {
    assertValidHeaders(message);
    if (!transport) {
      throw new AppError('SERVICE_UNAVAILABLE', 'Mail service is not configured');
    }
    await transport.sendMail({ ...message, from });
    if (isDevFallback) {
      deps.logger.info({ to: message.to, subject: message.subject }, 'mail rendered in local mode');
    }
  };

  return {
    send,
    sendPasswordReset: async (input) => {
      const rendered = renderPasswordResetEmail({
        locale: input.locale,
        resetUrl: input.resetUrl,
        ttlMinutes: input.ttlMinutes,
      });
      await send({ to: input.to, ...rendered });
    },
    close: () => {
      transport?.close?.();
    },
  };
}
