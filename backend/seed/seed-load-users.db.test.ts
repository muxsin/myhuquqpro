import { randomUUID } from 'node:crypto';
import { asc, eq, sql } from 'drizzle-orm';
import type { PgTable } from 'drizzle-orm/pg-core';
import { describe, expect, it } from 'vitest';
import { verifyPassword } from '../src/core/auth/password.js';
import type { Database } from '../src/core/db/client.js';
import { refreshTokens, users } from '../src/core/db/schema/accounts.js';
import {
  attempts,
  certificates,
  courseProgress,
  duelParticipants,
  duels,
  ledger,
  userQuestionState,
} from '../src/core/db/schema/activity.js';
import { questions } from '../src/core/db/schema/content.js';
import { proEvents } from '../src/core/db/schema/pro.js';
import { insertAttempt, insertTopic, insertUser } from '../tests/helpers/db-fixtures.js';
import { useTestDb } from '../tests/setup/db.js';
import {
  DEFAULT_LOAD_USER_PASSWORD,
  LOAD_PRO_DURATION_DAYS,
  cleanLoadUsers,
  formatLoadUserEmail,
  seedLoadUsers,
} from './seed-load-users.js';

const t = useTestDb();

const GUARD_OK = {
  allowLoadSeed: 'true',
  appUrl: 'https://staging.myhuquqpro.uz',
} as const;

async function countRows(db: Database, table: PgTable): Promise<number> {
  const [row] = await db.select({ count: sql<number>`count(*)::int` }).from(table);
  return row!.count;
}

describe('seedLoadUsers and cleanLoadUsers (postgres)', () => {
  it('inserts 20 load users with 5 PRO grants and valid password hashes', async () => {
    const fixedNow = new Date('2026-12-09T12:00:00.000Z');
    const result = await seedLoadUsers(t.db, {
      ...GUARD_OK,
      totalUsers: 20,
      proUsers: 5,
      now: () => fixedNow,
    });

    expect(result).toEqual({
      total: 20,
      proUsers: 5,
      inserted: 20,
      updated: 0,
      unchanged: 0,
    });

    const seededUsers = await t.db.select().from(users).orderBy(asc(users.email));
    expect(seededUsers).toHaveLength(20);
    expect(seededUsers[0]!.email).toBe(formatLoadUserEmail(1));
    expect(seededUsers[19]!.email).toBe(formatLoadUserEmail(20));

    const expectedProUntil = new Date(
      fixedNow.getTime() + LOAD_PRO_DURATION_DAYS * 24 * 60 * 60 * 1000,
    );

    const proCount = seededUsers.filter((u) => u.proUntil !== null).length;
    expect(proCount).toBe(5);

    for (let idx = 0; idx < seededUsers.length; idx += 1) {
      const user = seededUsers[idx]!;
      expect(user.role).toBe('user');
      expect(user.isOwner).toBe(false);
      expect(user.passwordHash).not.toBeNull();

      if (idx < 5) {
        expect(user.proUntil?.getTime()).toBe(expectedProUntil.getTime());
      } else {
        expect(user.proUntil).toBeNull();
      }
    }

    expect(await verifyPassword(seededUsers[0]!.passwordHash!, DEFAULT_LOAD_USER_PASSWORD)).toBe(
      true,
    );
    expect(await verifyPassword(seededUsers[0]!.passwordHash!, 'WrongPassword123!')).toBe(false);
    expect(seededUsers[19]!.passwordHash).toBe(seededUsers[0]!.passwordHash);

    const events = await t.db.select().from(proEvents);
    expect(events).toHaveLength(5);
    for (const event of events) {
      expect(event.source).toBe('admin');
      expect(event.days).toBe(LOAD_PRO_DURATION_DAYS);
      expect(event.proUntilAfter.getTime()).toBe(expectedProUntil.getTime());
    }
  });

  it('is idempotent on consecutive runs and refreshes expired PRO grants', async () => {
    const fixedNow = new Date('2026-12-09T12:00:00.000Z');
    await seedLoadUsers(t.db, {
      ...GUARD_OK,
      totalUsers: 20,
      proUsers: 5,
      now: () => fixedNow,
    });

    const rerun = await seedLoadUsers(t.db, {
      ...GUARD_OK,
      totalUsers: 20,
      proUsers: 5,
      now: () => fixedNow,
    });

    expect(rerun).toEqual({
      total: 20,
      proUsers: 5,
      inserted: 0,
      updated: 0,
      unchanged: 20,
    });
    expect(await countRows(t.db, users)).toBe(20);
    expect(await countRows(t.db, proEvents)).toBe(5);

    await t.db
      .update(users)
      .set({ proUntil: new Date('2025-01-01T00:00:00.000Z') })
      .where(eq(users.email, formatLoadUserEmail(1)));

    const refreshed = await seedLoadUsers(t.db, {
      ...GUARD_OK,
      totalUsers: 20,
      proUsers: 5,
      now: () => fixedNow,
    });

    expect(refreshed).toEqual({
      total: 20,
      proUsers: 5,
      inserted: 0,
      updated: 1,
      unchanged: 19,
    });
    expect(await countRows(t.db, proEvents)).toBe(6);
  });

  it('supports custom password option', async () => {
    await seedLoadUsers(t.db, {
      ...GUARD_OK,
      totalUsers: 3,
      proUsers: 1,
      password: 'CustomLoadPass!99',
    });

    const [first] = await t.db
      .select()
      .from(users)
      .where(eq(users.email, formatLoadUserEmail(1)));

    expect(first?.passwordHash).not.toBeNull();
    expect(await verifyPassword(first!.passwordHash!, 'CustomLoadPass!99')).toBe(true);
    expect(await verifyPassword(first!.passwordHash!, DEFAULT_LOAD_USER_PASSWORD)).toBe(false);
  });

  it('cleanLoadUsers removes load users and all dependent rows without touching other users', async () => {
    await seedLoadUsers(t.db, {
      ...GUARD_OK,
      totalUsers: 20,
      proUsers: 5,
    });

    const [loadUser1] = await t.db
      .select()
      .from(users)
      .where(eq(users.email, formatLoadUserEmail(1)));
    const [loadUser2] = await t.db
      .select()
      .from(users)
      .where(eq(users.email, formatLoadUserEmail(2)));
    const regularUser = await insertUser(t.db, {
      email: 'regular-user@example.uz',
      name: 'Regular User',
      proUntil: new Date('2027-06-01T00:00:00.000Z'),
    });

    const topic = await insertTopic(t.db, { id: 'topic_clean_test' });
    const [question] = await t.db
      .insert(questions)
      .values({
        id: 'q_clean_test_1',
        topicId: topic.id,
        type: 'mcq',
        bank: 'practice',
        text: { uz: 'Savol?' },
        options: [{ uz: 'A' }, { uz: 'B' }, { uz: 'C' }, { uz: 'D' }],
        correctIndex: 0,
      })
      .returning();

    const loadAttempt = await insertAttempt(t.db, {
      userId: loadUser1!.id,
      kind: 'practice',
      topicId: topic.id,
    });
    const regularAttempt = await insertAttempt(t.db, {
      userId: regularUser.id,
      kind: 'practice',
      topicId: topic.id,
    });

    await t.db.insert(certificates).values([
      {
        publicCode: 'CERT-LOAD-1',
        userId: loadUser1!.id,
        topicId: topic.id,
        attemptId: loadAttempt.id,
        holderName: 'Load User 0001',
        percent: 90,
      },
      {
        publicCode: 'CERT-REG-1',
        userId: regularUser.id,
        topicId: topic.id,
        attemptId: regularAttempt.id,
        holderName: 'Regular User',
        percent: 95,
      },
    ]);

    const [loadDuel] = await t.db
      .insert(duels)
      .values({
        slug: 'load-duel-slug',
        mode: 'link',
        creatorId: loadUser1!.id,
        questionIds: [question!.id],
        optionOrders: [[0, 1, 2, 3]],
        secondsPerQuestion: 30,
        expiresAt: new Date('2027-01-01T00:00:00.000Z'),
        winnerId: loadUser2!.id,
      })
      .returning();

    const [regularDuel] = await t.db
      .insert(duels)
      .values({
        slug: 'regular-duel-slug',
        mode: 'link',
        creatorId: regularUser.id,
        questionIds: [question!.id],
        optionOrders: [[0, 1, 2, 3]],
        secondsPerQuestion: 30,
        expiresAt: new Date('2027-01-01T00:00:00.000Z'),
        winnerId: regularUser.id,
      })
      .returning();

    await t.db.insert(duelParticipants).values([
      {
        duelId: loadDuel!.id,
        seat: 0,
        userId: loadUser1!.id,
        attemptId: loadAttempt.id,
      },
      {
        duelId: loadDuel!.id,
        seat: 1,
        userId: loadUser2!.id,
      },
      {
        duelId: regularDuel!.id,
        seat: 0,
        userId: regularUser.id,
        attemptId: regularAttempt.id,
      },
    ]);

    await t.db.insert(ledger).values([
      {
        userId: loadUser1!.id,
        coinsDelta: 10,
        xpDelta: 10,
        reason: 'quiz_reward',
        refId: randomUUID(),
      },
      {
        userId: regularUser.id,
        coinsDelta: 10,
        xpDelta: 10,
        reason: 'quiz_reward',
        refId: randomUUID(),
      },
    ]);

    await t.db.insert(courseProgress).values([
      { userId: loadUser1!.id, topicId: topic.id, readAt: new Date() },
      { userId: regularUser.id, topicId: topic.id, readAt: new Date() },
    ]);

    await t.db.insert(userQuestionState).values([
      { userId: loadUser1!.id, questionId: question!.id, seenAt: new Date() },
      { userId: regularUser.id, questionId: question!.id, seenAt: new Date() },
    ]);

    await t.db.insert(refreshTokens).values([
      {
        userId: loadUser1!.id,
        familyId: randomUUID(),
        tokenHash: `load-${randomUUID()}`,
        expiresAt: new Date('2027-01-01T00:00:00.000Z'),
      },
      {
        userId: regularUser.id,
        familyId: randomUUID(),
        tokenHash: `reg-${randomUUID()}`,
        expiresAt: new Date('2027-01-01T00:00:00.000Z'),
      },
    ]);

    await t.db.insert(proEvents).values({
      userId: regularUser.id,
      source: 'admin',
      days: 30,
      proUntilAfter: new Date('2027-06-01T00:00:00.000Z'),
    });

    const cleaned = await cleanLoadUsers(t.db, GUARD_OK);
    expect(cleaned).toEqual({ deletedUsers: 20 });

    const remainingUsers = await t.db.select().from(users);
    expect(remainingUsers).toHaveLength(1);
    expect(remainingUsers[0]!.id).toBe(regularUser.id);

    expect(await countRows(t.db, attempts)).toBe(1);
    expect(await countRows(t.db, proEvents)).toBe(1);
    expect(await countRows(t.db, duels)).toBe(1);
    expect(await countRows(t.db, duelParticipants)).toBe(1);
    expect(await countRows(t.db, ledger)).toBe(1);
    expect(await countRows(t.db, certificates)).toBe(1);
    expect(await countRows(t.db, courseProgress)).toBe(1);
    expect(await countRows(t.db, userQuestionState)).toBe(1);
    expect(await countRows(t.db, refreshTokens)).toBe(1);

    const secondClean = await cleanLoadUsers(t.db, GUARD_OK);
    expect(secondClean).toEqual({ deletedUsers: 0 });
  });

  it('enforces safety guard on both seedLoadUsers and cleanLoadUsers', async () => {
    await expect(
      seedLoadUsers(t.db, { allowLoadSeed: 'false', appUrl: 'http://localhost:3000' }),
    ).rejects.toThrow(/ALLOW_LOAD_SEED/);

    await expect(
      seedLoadUsers(t.db, { allowLoadSeed: 'true', appUrl: 'https://myhuquqpro.uz' }),
    ).rejects.toThrow(/production APP_URL/);

    await expect(
      cleanLoadUsers(t.db, { allowLoadSeed: 'false', appUrl: 'http://localhost:3000' }),
    ).rejects.toThrow(/ALLOW_LOAD_SEED/);

    await expect(
      cleanLoadUsers(t.db, { allowLoadSeed: 'true', appUrl: 'https://www.myhuquqpro.uz' }),
    ).rejects.toThrow(/production APP_URL/);

    expect(await countRows(t.db, users)).toBe(0);
  });
});
