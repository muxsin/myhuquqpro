import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  foreignKey,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  smallint,
  text,
  unique,
  uuid,
} from 'drizzle-orm/pg-core';
import { createdAt, id, timestamptz } from '../types.js';
import { users } from './accounts.js';
import { questions, topics } from './content.js';

export const attemptKind = pgEnum('attempt_kind', [
  'demo',
  'practice',
  'exam',
  'notebook',
  'course_s2',
  'course_s3',
  'duel',
  'legal_en',
]);
export const attemptSource = pgEnum('attempt_source', ['wrong', 'saved']);
export const attemptStatus = pgEnum('attempt_status', ['active', 'finished', 'expired']);
export const ledgerReason = pgEnum('ledger_reason', ['quiz_reward', 'pro_purchase']);
export const duelMode = pgEnum('duel_mode', ['link', 'live']);
export const duelStatus = pgEnum('duel_status', [
  'waiting',
  'in_progress',
  'finished',
  'expired',
  'abandoned',
]);
export const duelResult = pgEnum('duel_result', ['win', 'lose', 'draw']);

export const attempts = pgTable(
  'attempts',
  {
    id: id(),
    userId: uuid('user_id').references(() => users.id, { onDelete: 'cascade' }),
    guestTokenHash: text('guest_token_hash'),
    kind: attemptKind().notNull(),
    source: attemptSource(),
    retryOf: uuid('retry_of'),
    timerMinutes: integer('timer_minutes'),
    topicId: text('topic_id').references(() => topics.id, { onDelete: 'set null' }),
    status: attemptStatus().notNull().default('active'),
    startedAt: timestamptz('started_at').notNull().defaultNow(),
    deadlineAt: timestamptz('deadline_at'),
    finishedAt: timestamptz('finished_at'),
    questionCount: integer('question_count').notNull(),
    correctCount: integer('correct_count').notNull().default(0),
    percent: integer(),
    grade: text(),
    coinsAwarded: integer('coins_awarded').notNull().default(0),
    xpAwarded: integer('xp_awarded').notNull().default(0),
  },
  (t) => [
    foreignKey({
      name: 'attempts_retry_of_fkey',
      columns: [t.retryOf],
      foreignColumns: [t.id],
    }).onDelete('set null'),
    check('attempts_owner_check', sql`(${t.userId} is null) <> (${t.guestTokenHash} is null)`),
    index('attempts_user_finished_idx').on(t.userId, t.finishedAt.desc()),
    index('attempts_user_status_idx').on(t.userId, t.status),
    index('attempts_guest_token_hash_idx')
      .on(t.guestTokenHash)
      .where(sql`${t.guestTokenHash} is not null`),
    index('attempts_retry_of_idx').on(t.retryOf),
    index('attempts_topic_id_idx').on(t.topicId),
  ],
);

export const attemptItems = pgTable(
  'attempt_items',
  {
    attemptId: uuid('attempt_id')
      .notNull()
      .references(() => attempts.id, { onDelete: 'cascade' }),
    position: smallint().notNull(),
    questionId: text('question_id')
      .notNull()
      .references(() => questions.id, { onDelete: 'restrict' }),
    optionOrder: smallint('option_order').array(),
    answer: jsonb().$type<unknown>(),
    isCorrect: boolean('is_correct'),
    answeredAt: timestamptz('answered_at'),
    flagged: boolean().notNull().default(false),
  },
  (t) => [
    primaryKey({ name: 'attempt_items_pkey', columns: [t.attemptId, t.position] }),
    index('attempt_items_question_id_idx').on(t.questionId),
  ],
);

export const userQuestionState = pgTable(
  'user_question_state',
  {
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    questionId: text('question_id')
      .notNull()
      .references(() => questions.id, { onDelete: 'cascade' }),
    seenAt: timestamptz('seen_at'),
    solvedAt: timestamptz('solved_at'),
    wrongAt: timestamptz('wrong_at'),
    savedAt: timestamptz('saved_at'),
  },
  (t) => [
    primaryKey({ name: 'user_question_state_pkey', columns: [t.userId, t.questionId] }),
    index('user_question_state_question_id_idx').on(t.questionId),
    index('user_question_state_user_wrong_idx')
      .on(t.userId, t.wrongAt)
      .where(sql`${t.wrongAt} is not null`),
    index('user_question_state_user_saved_idx')
      .on(t.userId, t.savedAt)
      .where(sql`${t.savedAt} is not null`),
  ],
);

export const ledger = pgTable(
  'ledger',
  {
    id: id(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    coinsDelta: integer('coins_delta').notNull().default(0),
    xpDelta: integer('xp_delta').notNull().default(0),
    reason: ledgerReason().notNull(),
    refId: uuid('ref_id').notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    unique('ledger_user_reason_ref_key').on(t.userId, t.reason, t.refId),
    index('ledger_user_created_idx').on(t.userId, t.createdAt.desc()),
  ],
);

export const courseProgress = pgTable(
  'course_progress',
  {
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    topicId: text('topic_id')
      .notNull()
      .references(() => topics.id, { onDelete: 'cascade' }),
    readAt: timestamptz('read_at'),
    s2Best: integer('s2_best'),
    s2PassedAt: timestamptz('s2_passed_at'),
    s3Best: integer('s3_best'),
    s3PassedAt: timestamptz('s3_passed_at'),
  },
  (t) => [
    primaryKey({ name: 'course_progress_pkey', columns: [t.userId, t.topicId] }),
    index('course_progress_topic_id_idx').on(t.topicId),
  ],
);

export const certificates = pgTable(
  'certificates',
  {
    id: id(),
    publicCode: text('public_code').notNull().unique(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    topicId: text('topic_id')
      .notNull()
      .references(() => topics.id, { onDelete: 'restrict' }),
    attemptId: uuid('attempt_id')
      .notNull()
      .references(() => attempts.id, { onDelete: 'restrict' }),
    holderName: text('holder_name').notNull(),
    percent: integer().notNull(),
    issuedAt: timestamptz('issued_at').notNull().defaultNow(),
  },
  (t) => [
    unique('certificates_attempt_id_key').on(t.attemptId),
    unique('certificates_user_topic_key').on(t.userId, t.topicId),
    index('certificates_topic_id_idx').on(t.topicId),
  ],
);

export const duels = pgTable(
  'duels',
  {
    id: id(),
    slug: text().notNull().unique(),
    mode: duelMode().notNull(),
    status: duelStatus().notNull().default('waiting'),
    creatorId: uuid('creator_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    questionIds: text('question_ids').array().notNull(),
    optionOrders: jsonb('option_orders').$type<unknown>().notNull(),
    secondsPerQuestion: integer('seconds_per_question').notNull(),
    createdAt: createdAt(),
    expiresAt: timestamptz('expires_at').notNull(),
    finishedAt: timestamptz('finished_at'),
    winnerId: uuid('winner_id').references(() => users.id, { onDelete: 'set null' }),
  },
  (t) => [
    index('duels_creator_id_idx').on(t.creatorId),
    index('duels_winner_id_idx').on(t.winnerId),
    index('duels_status_expires_idx').on(t.status, t.expiresAt),
  ],
);

export const duelParticipants = pgTable(
  'duel_participants',
  {
    duelId: uuid('duel_id')
      .notNull()
      .references(() => duels.id, { onDelete: 'cascade' }),
    seat: smallint().notNull(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    attemptId: uuid('attempt_id').references(() => attempts.id, { onDelete: 'set null' }),
    correctCount: integer('correct_count'),
    durationMs: integer('duration_ms'),
    result: duelResult(),
  },
  (t) => [
    primaryKey({ name: 'duel_participants_pkey', columns: [t.duelId, t.seat] }),
    index('duel_participants_user_id_idx').on(t.userId),
    index('duel_participants_attempt_id_idx').on(t.attemptId),
  ],
);

export type Attempt = typeof attempts.$inferSelect;
export type NewAttempt = typeof attempts.$inferInsert;
export type AttemptItem = typeof attemptItems.$inferSelect;
export type NewAttemptItem = typeof attemptItems.$inferInsert;
export type UserQuestionState = typeof userQuestionState.$inferSelect;
export type NewUserQuestionState = typeof userQuestionState.$inferInsert;
export type LedgerEntry = typeof ledger.$inferSelect;
export type NewLedgerEntry = typeof ledger.$inferInsert;
export type CourseProgress = typeof courseProgress.$inferSelect;
export type NewCourseProgress = typeof courseProgress.$inferInsert;
export type Certificate = typeof certificates.$inferSelect;
export type NewCertificate = typeof certificates.$inferInsert;
export type Duel = typeof duels.$inferSelect;
export type NewDuel = typeof duels.$inferInsert;
export type DuelParticipant = typeof duelParticipants.$inferSelect;
export type NewDuelParticipant = typeof duelParticipants.$inferInsert;
