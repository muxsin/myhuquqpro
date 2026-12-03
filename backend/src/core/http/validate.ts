import type { RequestHandler } from 'express';
import type { z } from 'zod';
import { AppError } from './app-error.js';

export type RequestSchemas = {
  body?: z.ZodType;
  query?: z.ZodType;
  params?: z.ZodType;
};

type Part = keyof RequestSchemas;

export type ValidationIssue = { location: Part; path: string; message: string };

const PARTS: readonly Part[] = ['params', 'query', 'body'];

export function validate(schemas: RequestSchemas): RequestHandler {
  return (req, _res, next) => {
    const issues: ValidationIssue[] = [];
    const parsed: Partial<Record<Part, unknown>> = {};
    for (const part of PARTS) {
      const schema = schemas[part];
      if (!schema) continue;
      const result = schema.safeParse(req[part]);
      if (result.success) {
        parsed[part] = result.data;
        continue;
      }
      for (const issue of result.error.issues) {
        issues.push({ location: part, path: issue.path.join('.'), message: issue.message });
      }
    }
    if (issues.length > 0) {
      next(new AppError('VALIDATION_ERROR', 'Invalid input', issues));
      return;
    }
    for (const part of PARTS) {
      if (!(part in parsed)) continue;
      Object.defineProperty(req, part, {
        value: parsed[part],
        writable: true,
        configurable: true,
        enumerable: true,
      });
    }
    next();
  };
}
