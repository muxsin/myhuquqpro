import { randomUUID } from 'node:crypto';
import { eq, sql } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { ZodError } from 'zod';
import {
  expectPgError,
  insertAttempt,
  insertProCode,
  insertTopic,
  insertUser,
  settle,
} from '../../../tests/helpers/db-fixtures.js';
import { useTestDb } from '../../../tests/setup/db.js';
import { PG_ERROR } from './errors.js';
import { users } from './schema/accounts.js';
import { attempts, certificates, ledger } from './schema/activity.js';
import { topics } from './schema/content.js';
import { proCodes, proEvents } from './schema/pro.js';

const t = useTestDb();

describe('users', () => {
  it('accepts zero coins and xp', async () => {
    const user = await insertUser(t.db, { coins: 0, xp: 0 });
    expect(user.coins).toBe(0);
  });

  it('rejects negative coins on insert and update', async () => {
    await expectPgError(
      insertUser(t.db, { coins: -1 }),
      PG_ERROR.checkViolation,
      'users_coins_check',
    );
    const user = await insertUser(t.db, { coins: 5 });
    await expectPgError(
      t.db
        .update(users)
        .set({ coins: sql`${users.coins} - 6` })
        .where(eq(users.id, user.id)),
      PG_ERROR.checkViolation,
      'users_coins_check',
    );
    const [after] = await t.db.select().from(users).where(eq(users.id, user.id));
    expect(after!.coins).toBe(5);
  });

  it('rejects negative xp', async () => {
    await expectPgError(insertUser(t.db, { xp: -1 }), PG_ERROR.checkViolation, 'users_xp_check');
  });

  it('treats email as case-insensitive and unique among live users', async () => {
    await insertUser(t.db, { email: 'Ali@Example.uz' });
    await expectPgError(
      insertUser(t.db, { email: 'ali@example.uz' }),
      PG_ERROR.uniqueViolation,
      'users_email_key',
    );
  });

  it('frees the email of a soft-deleted user', async () => {
    await insertUser(t.db, { email: 'gone@example.uz', deletedAt: new Date() });
    const user = await insertUser(t.db, { email: 'gone@example.uz' });
    expect(user.email).toBe('gone@example.uz');
  });

  it('rejects a role outside the enum', async () => {
    await expectPgError(
      t.db.execute(sql`insert into users (name, role) values ('x', 'owner')`),
      PG_ERROR.invalidTextRepresentation,
    );
  });
});

describe('ledger', () => {
  it('rejects a second row with the same user, reason and ref', async () => {
    const user = await insertUser(t.db);
    const refId = randomUUID();
    await t.db.insert(ledger).values({ userId: user.id, reason: 'quiz_reward', refId, xpDelta: 5 });
    await expectPgError(
      t.db.insert(ledger).values({ userId: user.id, reason: 'quiz_reward', refId, xpDelta: 5 }),
      PG_ERROR.uniqueViolation,
      'ledger_user_reason_ref_key',
    );
  });

  it('allows the same ref for another reason or another user', async () => {
    const [a, b] = [await insertUser(t.db), await insertUser(t.db)];
    const refId = randomUUID();
    await t.db.insert(ledger).values([
      { userId: a.id, reason: 'quiz_reward', refId },
      { userId: a.id, reason: 'pro_purchase', refId },
      { userId: b.id, reason: 'quiz_reward', refId },
    ]);
    const all = await t.db.select().from(ledger);
    expect(all).toHaveLength(3);
  });
});

describe('pro_events', () => {
  it('rejects a second redemption of the same code by the same user', async () => {
    const user = await insertUser(t.db);
    const code = await insertProCode(t.db, { maxUses: 5 });
    const event = {
      userId: user.id,
      source: 'code' as const,
      codeId: code.id,
      days: 30,
      proUntilAfter: new Date(),
    };
    await t.db.insert(proEvents).values(event);
    await expectPgError(
      t.db.insert(proEvents).values(event),
      PG_ERROR.uniqueViolation,
      'pro_events_code_user_key',
    );
  });

  it('allows many events without a code for the same user', async () => {
    const user = await insertUser(t.db);
    const event = { userId: user.id, source: 'admin' as const, days: 7, proUntilAfter: new Date() };
    await t.db.insert(proEvents).values([event, { ...event, days: -7 }]);
    expect(await t.db.select().from(proEvents)).toHaveLength(2);
  });
});

describe('pro_codes', () => {
  it('allows uses_count up to max_uses and rejects one more', async () => {
    const code = await insertProCode(t.db, { maxUses: 2, usesCount: 2 });
    expect(code.usesCount).toBe(2);
    await expectPgError(
      t.db
        .update(proCodes)
        .set({ usesCount: sql`${proCodes.usesCount} + 1` })
        .where(eq(proCodes.id, code.id)),
      PG_ERROR.checkViolation,
      'pro_codes_uses_count_check',
    );
  });

  it('rejects non-positive duration and max uses', async () => {
    await expectPgError(
      insertProCode(t.db, { durationDays: 0 }),
      PG_ERROR.checkViolation,
      'pro_codes_duration_days_check',
    );
    await expectPgError(
      insertProCode(t.db, { maxUses: 0 }),
      PG_ERROR.checkViolation,
      'pro_codes_max_uses_check',
    );
  });
});

describe('attempts', () => {
  it('accepts a user attempt and a guest attempt', async () => {
    const user = await insertUser(t.db);
    const own = await insertAttempt(t.db, { userId: user.id });
    const guest = await insertAttempt(t.db, { guestTokenHash: 'guest-hash' });
    expect(own.guestTokenHash).toBeNull();
    expect(guest.userId).toBeNull();
  });

  it('rejects an attempt with neither a user nor a guest token', async () => {
    await expectPgError(
      insertAttempt(t.db, { userId: null, guestTokenHash: null }),
      PG_ERROR.checkViolation,
      'attempts_owner_check',
    );
  });

  it('rejects an attempt with both a user and a guest token', async () => {
    const user = await insertUser(t.db);
    await expectPgError(
      insertAttempt(t.db, { userId: user.id, guestTokenHash: 'guest-hash' }),
      PG_ERROR.checkViolation,
      'attempts_owner_check',
    );
  });

  it('rejects an update that leaves a guest attempt without an owner', async () => {
    const guest = await insertAttempt(t.db, { guestTokenHash: 'guest-hash' });
    await expectPgError(
      t.db.update(attempts).set({ guestTokenHash: null }).where(eq(attempts.id, guest.id)),
      PG_ERROR.checkViolation,
      'attempts_owner_check',
    );
  });

  it('allows claiming a guest attempt by swapping the token for a user in one update', async () => {
    const user = await insertUser(t.db);
    const guest = await insertAttempt(t.db, { guestTokenHash: 'guest-hash' });
    const [claimed] = await t.db
      .update(attempts)
      .set({ userId: user.id, guestTokenHash: null })
      .where(eq(attempts.id, guest.id))
      .returning();
    expect(claimed).toMatchObject({ userId: user.id, guestTokenHash: null });
  });

  it('has partial notebook indexes on user_question_state and attempts finished index', async () => {
    const result = await t.db.execute<{ tablename: string; indexname: string; indexdef: string }>(
      sql`select tablename, indexname, indexdef from pg_indexes where schemaname = 'public' and tablename in ('attempts', 'user_question_state') order by indexname`,
    );
    const byName = new Map(result.rows.map((row) => [row.indexname, row]));

    expect(byName.get('attempts_user_finished_idx')?.indexdef).toContain(
      '(user_id, finished_at DESC NULLS LAST)',
    );
    expect(byName.get('user_question_state_user_wrong_idx')?.indexdef).toContain(
      '(user_id, wrong_at) WHERE (wrong_at IS NOT NULL)',
    );
    expect(byName.get('user_question_state_user_saved_idx')?.indexdef).toContain(
      '(user_id, saved_at) WHERE (saved_at IS NOT NULL)',
    );
  });
});

describe('certificates', () => {
  async function setup() {
    const user = await insertUser(t.db);
    const [topicA, topicB] = [await insertTopic(t.db), await insertTopic(t.db)];
    const attempt = await insertAttempt(t.db, { userId: user.id, topicId: topicA.id });
    const base = {
      userId: user.id,
      topicId: topicA.id,
      attemptId: attempt.id,
      holderName: 'Ali Valiyev',
      percent: 90,
    };
    return { user, topicA, topicB, attempt, base };
  }

  it('rejects a second certificate for the same attempt', async () => {
    const { topicB, base } = await setup();
    await t.db.insert(certificates).values({ ...base, publicCode: 'MHP-AAAA-0001' });
    await expectPgError(
      t.db
        .insert(certificates)
        .values({ ...base, topicId: topicB.id, publicCode: 'MHP-AAAA-0002' }),
      PG_ERROR.uniqueViolation,
      'certificates_attempt_id_key',
    );
  });

  it('rejects a second certificate for the same user and topic', async () => {
    const { user, topicA, base } = await setup();
    await t.db.insert(certificates).values({ ...base, publicCode: 'MHP-AAAA-0001' });
    const other = await insertAttempt(t.db, { userId: user.id, topicId: topicA.id });
    await expectPgError(
      t.db
        .insert(certificates)
        .values({ ...base, attemptId: other.id, publicCode: 'MHP-AAAA-0002' }),
      PG_ERROR.uniqueViolation,
      'certificates_user_topic_key',
    );
  });
});

describe('i18n columns', () => {
  it('reject text without uz before reaching the database', async () => {
    const invalid = { uz: '' };
    const error = await settle(
      (async () => {
        await t.db
          .insert(topics)
          .values({ id: 'x', sort: 1, icon: 'scale', name: invalid, description: invalid });
      })(),
    );
    expect(error).toBeInstanceOf(ZodError);
    expect(await t.db.select().from(topics)).toHaveLength(0);
  });
});
