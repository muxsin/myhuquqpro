import { DrizzleQueryError } from 'drizzle-orm';
import pg from 'pg';
import { describe, expect, it } from 'vitest';
import { PG_ERROR, findPgError, isPgError } from './errors.js';

function dbError(code: string, constraint?: string): pg.DatabaseError {
  const error = new pg.DatabaseError('failed', 0, 'error');
  error.code = code;
  error.constraint = constraint;
  return error;
}

describe('findPgError', () => {
  it('returns a direct database error', () => {
    const error = dbError(PG_ERROR.uniqueViolation);
    expect(findPgError(error)).toBe(error);
  });

  it('unwraps a drizzle query error', () => {
    const cause = dbError(PG_ERROR.checkViolation);
    expect(findPgError(new DrizzleQueryError('select 1', [], cause))).toBe(cause);
  });

  it('returns undefined for non-database errors', () => {
    expect(findPgError(new Error('x'))).toBeUndefined();
    expect(findPgError('23505')).toBeUndefined();
    expect(findPgError({ code: PG_ERROR.uniqueViolation })).toBeUndefined();
    expect(findPgError(Object.assign(new Error('pipe'), { code: 'EPIPE' }))).toBeUndefined();
  });

  it('stops at a bounded cause depth', () => {
    let error: Error = dbError(PG_ERROR.uniqueViolation);
    for (let i = 0; i < 10; i += 1) error = new Error('wrap', { cause: error });
    expect(findPgError(error)).toBeUndefined();
  });
});

describe('isPgError', () => {
  const error = new DrizzleQueryError('q', [], dbError(PG_ERROR.uniqueViolation, 'ledger_key'));

  it('matches code and optional constraint', () => {
    expect(isPgError(error, PG_ERROR.uniqueViolation)).toBe(true);
    expect(isPgError(error, PG_ERROR.uniqueViolation, 'ledger_key')).toBe(true);
    expect(isPgError(error, PG_ERROR.uniqueViolation, 'other_key')).toBe(false);
    expect(isPgError(error, PG_ERROR.checkViolation)).toBe(false);
    expect(isPgError(new Error('x'), PG_ERROR.uniqueViolation)).toBe(false);
  });
});
