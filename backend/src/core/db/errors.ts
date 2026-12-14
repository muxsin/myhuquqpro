import pg from 'pg';

export const PG_ERROR = {
  uniqueViolation: '23505',
  checkViolation: '23514',
  foreignKeyViolation: '23503',
  invalidTextRepresentation: '22P02',
  serializationFailure: '40001',
  deadlockDetected: '40P01',
  objectInUse: '55006',
  insufficientPrivilege: '42501',
  raiseException: 'P0001',
} as const;

export type PgErrorCode = (typeof PG_ERROR)[keyof typeof PG_ERROR];

const MAX_CAUSE_DEPTH = 5;

export function findPgError(error: unknown): pg.DatabaseError | undefined {
  let current: unknown = error;
  for (let depth = 0; depth <= MAX_CAUSE_DEPTH; depth += 1) {
    if (current instanceof pg.DatabaseError) return current;
    if (!(current instanceof Error)) return undefined;
    current = current.cause;
  }
  return undefined;
}

export function isPgError(error: unknown, code: PgErrorCode, constraint?: string): boolean {
  const found = findPgError(error);
  if (found?.code !== code) return false;
  return constraint === undefined || found.constraint === constraint;
}
