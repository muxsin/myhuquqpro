import type { ErrorRequestHandler } from 'express';
import type { Logger } from '../logger/logger.js';
import { AppError, toErrorBody } from './app-error.js';

type HttpLikeError = { type?: unknown; status?: unknown; statusCode?: unknown };

const BODY_PARSER_ERRORS: Readonly<Record<string, () => AppError>> = {
  'entity.too.large': () => new AppError('PAYLOAD_TOO_LARGE', 'Request body is too large'),
  'entity.parse.failed': () => new AppError('BAD_REQUEST', 'Malformed JSON body'),
  'encoding.unsupported': () =>
    new AppError('UNSUPPORTED_MEDIA_TYPE', 'Unsupported content encoding'),
  'charset.unsupported': () => new AppError('UNSUPPORTED_MEDIA_TYPE', 'Unsupported charset'),
};

function isObject(value: unknown): value is HttpLikeError {
  return typeof value === 'object' && value !== null;
}

export function toAppError(error: unknown): AppError | undefined {
  if (error instanceof AppError) return error;
  if (!isObject(error)) return undefined;
  if (typeof error.type === 'string') {
    const known = BODY_PARSER_ERRORS[error.type];
    if (known) return known();
  }
  const status = typeof error.status === 'number' ? error.status : error.statusCode;
  if (typeof status === 'number' && status >= 400 && status < 500) {
    return new AppError('BAD_REQUEST', 'Bad request');
  }
  return undefined;
}

export function createErrorHandler(logger: Logger): ErrorRequestHandler {
  return (error: unknown, req, res, next) => {
    if (res.headersSent) {
      next(error);
      return;
    }
    const log = (req as { log?: Logger }).log ?? logger;
    const appError = toAppError(error);
    if (appError) {
      if (appError.status >= 500) log.error({ err: error }, 'request failed');
      res.status(appError.status).json(toErrorBody(appError));
      return;
    }
    log.error({ err: error }, 'unhandled error');
    res
      .status(500)
      .json(toErrorBody(new AppError('INTERNAL', 'Something went wrong. Try again later.')));
  };
}
