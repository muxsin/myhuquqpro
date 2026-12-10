# Database

PostgreSQL with Drizzle ([ADR 0004](../decisions/0004-postgres-drizzle.md)). Schema in `backend/src/core/db/schema/`, one file per area. Ids are UUID v7 unless noted; content seeded from legacy keeps its legacy id as a text key (or deterministic UUID v5 for UUID-PK tables).

Translatable text is `jsonb` `{ "uz": "...", "ru"?: "...", "en"?: "..." }` (type `I18nText`); `uz` is required.

## Accounts

| Table | Key columns |
| ----- | ----------- |
| `users` | email (citext, unique, null for none), password_hash (null for Google-only), google_sub (unique, null), name, role (`user` \| `admin`), is_owner, locale, pro_until, coins, xp, attempts_count, best_percent, best_grade, blocked_at, timestamps, deleted_at |
| `refresh_tokens` | user_id, family_id, token_hash, expires_at, revoked_at, replaced_by, ip, user_agent |
| `password_resets` | user_id, token_hash, expires_at, used_at |

## Learning content

| Table | Key columns |
| ----- | ----------- |
| `topics` | id (text: `konstitutsiya` …), sort, icon (lucide name), name, description |
| `questions` | id (text, legacy ids kept), topic_id, type (`mcq` \| `open`), bank (`practice` \| `cert_y1` \| `cert_y2` \| `cert_open` \| `legal_en`), scenario_set_id, scenario_text, text, options (I18nText[4]), correct_index, accepted_answers (text[]), display_answer, explanation, is_active, timestamps, deleted_at |
| `scenario_sets` | id (text), topic_id |
| `lectures` | topic_id, position, heading, body |
| `cheatsheet_items` | position, topic, metric, rule |
| `laws` | position, number, title, url |
| `legal_terms` | id (slug of the English term), en, translation (I18nText), category, example, position |
| `collocations` | position, phrase, meaning |
| `consulting_cases` | position, badge, title, solution |
| `articles` | legacy_id, slug (unique, locked after first publish), category, related_topic_id, title, summary, body (Markdown per locale), author_name, status (`draft` \| `published`), published_at, reading_minutes, created_by, timestamps, deleted_at |
| `videos` | title, topic_id, youtube_id, position, created_by, timestamps, deleted_at |
| `landing_pages` | slug (`huquq-milliy-sertifikat` …), title, description, keywords, pill, h1, lead, blocks (jsonb), updated_at |
| `shop_items` | id (text `sp1` …), category, title, description, price_uzs (int), position, is_active |
| `site_settings` | key (`ticker` …), value (jsonb), updated_by, updated_at |

## Activity

| Table | Key columns |
| ----- | ----------- |
| `attempts` | user_id (null for guests), guest_token_hash, kind (`demo` \| `practice` \| `exam` \| `notebook` \| `course_s2` \| `course_s3` \| `duel` \| `legal_en`), source (`wrong` \| `saved`, notebook only), retry_of, timer_minutes, topic_id, status (`active` \| `finished` \| `expired` = abandoned for a newer attempt, never scored), started_at, deadline_at, finished_at, question_count, correct_count, percent, grade, coins_awarded, xp_awarded |
| `attempt_items` | attempt_id + position (pk), question_id, option_order (smallint[]), answer (jsonb), is_correct, answered_at, flagged |
| `user_question_state` | user_id + question_id (pk), seen_at, solved_at, wrong_at, saved_at |
| `ledger` | user_id, coins_delta, xp_delta, reason (`quiz_reward` \| `pro_purchase`), ref_id (attempt id for `quiz_reward`, client `requestId` uuid for `pro_purchase`); unique (user_id, reason, ref_id) |
| `course_progress` | user_id + topic_id (pk), read_at, s2_best, s2_passed_at, s3_best, s3_passed_at |
| `certificates` | public_code (unique, `MHP-XXXX-XXXX`), user_id, topic_id, attempt_id (unique), holder_name, percent, issued_at; unique (user_id, topic_id) |
| `duels` | slug (unique, random 10 chars), mode (`link` \| `live`), status (`waiting` \| `in_progress` \| `finished` \| `expired` \| `abandoned`), creator_id, question_ids (text[]), option_orders (jsonb), seconds_per_question, created_at, expires_at, finished_at, winner_id (user id, null for a draw) |
| `duel_participants` | duel_id + seat (pk), user_id, attempt_id, correct_count, duration_ms, result (`win` \| `lose` \| `draw`) |

## PRO and admin

| Table | Key columns |
| ----- | ----------- |
| `pro_codes` | code_hash (unique), code_hint (last 4), duration_days, max_uses, uses_count, expires_at, note, created_by, created_at, revoked_at |
| `pro_events` | user_id, source (`code` \| `coins` \| `admin`), code_id, days (negative for an admin revoke), pro_until_after, created_by, created_at; unique (code_id, user_id) |
| `audit_log` | actor_id, action, entity, entity_id, before, after, ip, created_at (append-only) |

## Indexes and rules

- Every foreign key indexed. `users (xp desc) where deleted_at is null` for the leaderboard.
- `questions (topic_id, bank) where is_active`. `attempts (user_id, finished_at desc)`. `user_question_state (user_id, wrong_at) where wrong_at is not null` and `(user_id, saved_at) where saved_at is not null` (migration `0002_complete_thor_girl.sql`). `articles (status, published_at desc)`.
- `0004_perf_indexes.sql`: 6 partial/composite B-tree indexes (`users_leaderboard_idx`, `questions_active_bank_type_id_idx`, `questions_active_topic_bank_id_idx`, `questions_active_y2_scenario_idx`, `articles_published_order_idx`, `articles_published_category_order_idx`) plus `plpgsql` `mhp_normalize()` so Postgres uses all 5 GIN trigram indexes from `0003_search_trgm.sql`.
- `coins`, `xp`, `pro_until` change only in a transaction that also writes `ledger` or `pro_events`.
- Check constraints: `users.coins >= 0`, `users.xp >= 0`; `attempts` has exactly one of `user_id` or `guest_token_hash`; `pro_codes` `duration_days > 0`, `max_uses > 0`, `uses_count` between 0 and `max_uses`.
- `audit_log` is append-only: a trigger rejects UPDATE, DELETE and TRUNCATE (migration `0001`). Test cleanup disables it with `session_replication_role`.
- `withTx(db, work, { retries })` (`core/db/tx.ts`) takes the root database only, never a `Tx`. It retries on serialization failure and deadlock, at most 2 retries with 20-80 ms jitter.
- Pool: connect timeout 2 s, idle-in-transaction 10 s, statement 5 s (constants in `core/config/constants.ts`).
- Migrations: `0000_init.sql` may be edited only until a real database has applied it; after that, new migrations only.
- Roles: `myhuquqpro_owner` owns everything and runs migrations; the app role `myhuquqpro` has DML only, no `TRUNCATE`, `SELECT, INSERT` on `audit_log` ([ADR 0018](../decisions/0018-db-roles.md)).
- `legal_en` questions are generated from `legal_terms` (one row per term, fixed wrong options) and excluded from practice, duel and search.
- Questions in a scenario set are ordered by id (`c_y2_<set>_<n>`).
