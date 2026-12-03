import { pino } from 'pino';
import type { DestinationStream, Logger, LoggerOptions } from 'pino';
import { LOG_REDACT_PATHS } from '../config/constants.js';
import type { Env } from '../config/env.js';

export type { Logger };

export type LoggerConfig = {
  level: Env['LOG_LEVEL'];
  pretty: boolean;
};

export function loggerOptions(config: LoggerConfig): LoggerOptions {
  const options: LoggerOptions = {
    level: config.level,
    redact: { paths: [...LOG_REDACT_PATHS], censor: '[redacted]' },
    base: null,
    timestamp: pino.stdTimeFunctions.isoTime,
  };
  if (config.pretty) {
    options.transport = { target: 'pino-pretty', options: { colorize: true } };
  }
  return options;
}

export type SerializedRequestInput = {
  id: unknown;
  method: string;
  url: string | undefined;
  headers: Record<string, unknown>;
  remoteAddress?: string | undefined;
};

export function serializeRequest(req: SerializedRequestInput) {
  return {
    id: req.id,
    method: req.method,
    path: req.url?.split('?')[0],
    headers: req.headers,
    remoteAddress: req.remoteAddress,
  };
}

export function createLogger(config: LoggerConfig, destination?: DestinationStream): Logger {
  const options = loggerOptions(config);
  if (destination) {
    delete options.transport;
    return pino(options, destination);
  }
  return pino(options);
}
