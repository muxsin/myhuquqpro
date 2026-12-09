import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  index,
  integer,
  pgEnum,
  pgTable,
  text,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { citext, createdAt, id, softDelete, timestamps, timestamptz } from '../types.js';

export const userRole = pgEnum('user_role', ['user', 'admin']);

export const users = pgTable(
  'users',
  {
    id: id(),
    email: citext(),
    passwordHash: text('password_hash'),
    googleSub: text('google_sub'),
    name: text().notNull(),
    role: userRole().notNull().default('user'),
    isOwner: boolean('is_owner').notNull().default(false),
    locale: text().notNull().default('uz'),
    proUntil: timestamptz('pro_until'),
    coins: integer().notNull().default(0),
    xp: integer().notNull().default(0),
    attemptsCount: integer('attempts_count').notNull().default(0),
    bestPercent: integer('best_percent'),
    bestGrade: text('best_grade'),
    blockedAt: timestamptz('blocked_at'),
    ...timestamps(),
    ...softDelete(),
  },
  (t) => [
    check('users_coins_check', sql`${t.coins} >= 0`),
    check('users_xp_check', sql`${t.xp} >= 0`),
    uniqueIndex('users_email_key')
      .on(t.email)
      .where(sql`${t.deletedAt} is null`),
    uniqueIndex('users_google_sub_key')
      .on(t.googleSub)
      .where(sql`${t.deletedAt} is null`),
    index('users_xp_idx')
      .on(t.xp.desc())
      .where(sql`${t.deletedAt} is null`),
    index('users_leaderboard_idx')
      .on(t.xp.desc(), t.createdAt.asc(), t.id.asc())
      .where(sql`${t.deletedAt} is null and ${t.blockedAt} is null`),
  ],
);

export const refreshTokens = pgTable(
  'refresh_tokens',
  {
    id: id(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    familyId: uuid('family_id').notNull(),
    tokenHash: text('token_hash').notNull().unique(),
    expiresAt: timestamptz('expires_at').notNull(),
    revokedAt: timestamptz('revoked_at'),
    replacedBy: uuid('replaced_by'),
    ip: text(),
    userAgent: text('user_agent'),
    createdAt: createdAt(),
  },
  (t) => [
    index('refresh_tokens_user_id_idx').on(t.userId),
    index('refresh_tokens_family_id_idx').on(t.familyId),
  ],
);

export const passwordResets = pgTable(
  'password_resets',
  {
    id: id(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    tokenHash: text('token_hash').notNull().unique(),
    expiresAt: timestamptz('expires_at').notNull(),
    usedAt: timestamptz('used_at'),
    createdAt: createdAt(),
  },
  (t) => [index('password_resets_user_id_idx').on(t.userId)],
);

export type User = typeof users.$inferSelect;
export type NewUser = typeof users.$inferInsert;
export type RefreshToken = typeof refreshTokens.$inferSelect;
export type NewRefreshToken = typeof refreshTokens.$inferInsert;
export type PasswordReset = typeof passwordResets.$inferSelect;
export type NewPasswordReset = typeof passwordResets.$inferInsert;
