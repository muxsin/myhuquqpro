import { pino } from 'pino';
import type { DestinationStream, LogFn, Logger, LoggerOptions } from 'pino';
import { LOG_ERROR_MAX_DEPTH, LOG_REDACT_PATHS } from '../config/constants.js';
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
    serializers: { err: serializeError },
    hooks: { logMethod: withSafeErrorMessage },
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

export type SerializedError = {
  type: string;
  message: string;
  stack?: string;
  code?: string | number;
  constraint?: string;
  status?: number;
  cause?: SerializedError;
  errors?: SerializedError[];
};

const PARAMS_MARKER = 'params:';
const STACK_FRAME = /^\s+at /;

function trimMessage(message: string): string {
  const index = message.indexOf(PARAMS_MARKER);
  return (index === -1 ? message : message.slice(0, index)).trimEnd();
}

function unwrapError(value: unknown): unknown {
  if (value instanceof Error) return value;
  if (typeof value === 'object' && value !== null && 'raw' in value) return value.raw;
  return value;
}

function serializeKnownError(error: Error, depth: number): SerializedError {
  const type = error.constructor.name || error.name;
  const message = trimMessage(error.message);
  const out: SerializedError = { type, message };
  const frames = (error.stack ?? '').split('\n').filter((line) => STACK_FRAME.test(line));
  if (frames.length > 0) out.stack = [`${type}: ${message}`, ...frames].join('\n');

  const fields = error as Error & Record<string, unknown>;
  const { code, constraint, status } = fields;
  if (typeof code === 'string' || typeof code === 'number') out.code = code;
  if (typeof constraint === 'string') out.constraint = constraint;
  if (typeof status === 'number') out.status = status;

  if (depth < LOG_ERROR_MAX_DEPTH) {
    if (error.cause instanceof Error) out.cause = serializeKnownError(error.cause, depth + 1);
    if (error instanceof AggregateError) {
      out.errors = error.errors
        .filter((inner): inner is Error => inner instanceof Error)
        .map((inner) => serializeKnownError(inner, depth + 1));
    }
  }
  return out;
}

export function serializeError(value: unknown): unknown {
  const error = unwrapError(value);
  return error instanceof Error ? serializeKnownError(error, 0) : value;
}

function loggedError(value: unknown): Error | undefined {
  if (value instanceof Error) return value;
  if (typeof value !== 'object' || value === null || 'msg' in value) return undefined;
  return 'err' in value && value.err instanceof Error ? value.err : undefined;
}

function withSafeErrorMessage(this: Logger, args: Parameters<LogFn>, method: LogFn): void {
  const error = args.length === 1 ? loggedError(args[0]) : undefined;
  if (error) {
    method.call(this, args[0], trimMessage(error.message));
    return;
  }
  method.apply(this, args);
}

export function createLogger(config: LoggerConfig, destination?: DestinationStream): Logger {
  const options = loggerOptions(config);
  if (destination) {
    delete options.transport;
    return pino(options, destination);
  }
  return pino(options);
}
