import { randomUUID } from 'node:crypto';
import { expect } from 'vitest';
import type { Database } from '../../src/core/db/client.js';
import { findPgError } from '../../src/core/db/errors.js';
import type { PgErrorCode } from '../../src/core/db/errors.js';
import { users } from '../../src/core/db/schema/accounts.js';
import type { NewUser, User } from '../../src/core/db/schema/accounts.js';
import { attempts } from '../../src/core/db/schema/activity.js';
import type { Attempt, NewAttempt } from '../../src/core/db/schema/activity.js';
import { topics } from '../../src/core/db/schema/content.js';
import type { NewTopic, Topic } from '../../src/core/db/schema/content.js';
import { proCodes } from '../../src/core/db/schema/pro.js';
import type { NewProCode, ProCode } from '../../src/core/db/schema/pro.js';

export async function insertUser(db: Database, values: Partial<NewUser> = {}): Promise<User> {
  const [row] = await db
    .insert(users)
    .values({ name: 'Test User', ...values })
    .returning();
  return row!;
}

export async function insertTopic(db: Database, values: Partial<NewTopic> = {}): Promise<Topic> {
  const [row] = await db
    .insert(topics)
    .values({
      id: `topic_${randomUUID().slice(0, 8)}`,
      sort: 1,
      icon: 'scale',
      name: { uz: 'Mavzu' },
      description: { uz: 'Tavsif' },
      ...values,
    })
    .returning();
  return row!;
}

export async function insertAttempt(
  db: Database,
  values: Partial<NewAttempt> = {},
): Promise<Attempt> {
  const [row] = await db
    .insert(attempts)
    .values({
      kind: 'exam',
      questionCount: 10,
      ...(values.userId ? {} : { guestTokenHash: randomUUID() }),
      ...values,
    })
    .returning();
  return row!;
}

export async function insertProCode(
  db: Database,
  values: Partial<NewProCode> = {},
): Promise<ProCode> {
  const [row] = await db
    .insert(proCodes)
    .values({
      codeHash: randomUUID(),
      codeHint: 'AB12',
      durationDays: 30,
      ...values,
    })
    .returning();
  return row!;
}

export async function settle(promise: PromiseLike<unknown>): Promise<unknown> {
  try {
    await promise;
    return undefined;
  } catch (error) {
    return error;
  }
}

export async function expectPgError(
  promise: PromiseLike<unknown>,
  code: PgErrorCode,
  constraint?: string,
): Promise<void> {
  const error = await settle(promise);
  const found = findPgError(error);
  expect(found?.code, `expected SQLSTATE ${code}, got ${String(error)}`).toBe(code);
  if (constraint !== undefined) expect(found?.constraint).toBe(constraint);
}
