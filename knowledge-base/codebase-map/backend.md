# Backend map (`backend/`)

Layers and rules: [architecture/backend.md](../architecture/backend.md). Paths relative to `backend/`.

## Project

| Path | Purpose |
| ---- | ------- |
| `package.json` | Exact versions, Node >= 22.12; Express 5, Drizzle, ioredis, socket.io, Zod; scripts `dev`, `build`, `start`, `typecheck`, `lint`, `lint:files`, `test`, `test:unit`, `test:db`, `test:watch`, `test:coverage`, `db:generate`, `db:migrate`, `db:migrate:prod`, `db:studio`, `seed:content`, `seed:owner`, `seed:dev`, `seed:load-users`, `e2e:server` |
| `drizzle.config.ts` | drizzle-kit config for `db:*` scripts |
| `tsconfig.json` | Strict TS (`src`, `tests`, `scripts`, `seed`, `load`); `tsconfig.build.json` extends it for `build` to `dist/` (gitignored) |
| `eslint.config.js` | Flat config: typed rules, import-x, module and test overrides |
| `vitest.config.ts` | Tests `{src,seed}/**/*.test.ts` (`unit`), `{src,seed}/**/*.db.test.ts` (`db` when Postgres is available); v8 coverage 90% lines / 85% branches (`src/**`, `src/core/**` too); `server.ts` excluded |
| `.env.example` | Every env var with comments |
| `docker-compose.yml` | Dev Postgres 18 (user and db `mhp`) and Redis 8 (no persistence), both on 127.0.0.1 |
| `README.md` | Run locally and command table |

## App

| Path | Purpose |
| ---- | ------- |
| `src/app.ts` | `createApp({ env, logger, redis, db, googleVerifier, mailer, revalidator })`: helmet, pino-http (`x-request-id`), rate limit, json (100 KB; 256 KB on `/api/admin/articles`), cookies, `health`/`auth`/`users`/`topics`/`course`/`certificates`/`me/certificates`/`me/duels`/`practice`/`duels`/`progress`/`pro`/`shop`/`videos`/`lectures`/`cheatsheet`/`laws`/`legal-english`/`consulting`/`articles`/`search`/`landing`/`ticker` routes, `/api/admin` via `createAdminRouter`, + attempt policies (`demo`, `practice`, `notebook`, `exam`, `course_s2`, `course_s3`, `legal_en`, `duel`), 404, error handler |
| `src/app.admin-domains.ts` | `mountAdminBodyParsers()` (256 KB articles, 5 MB question import) and `createAdminDomains()`: the list of `<domain>.admin.routes` mounted under `/api/admin` |
| `src/server.ts` | Parses env (exit 1 with names only), logger, optional Redis, Socket.IO + live duel gateway + boot recovery, listen on `API_HOST:PORT`, graceful shutdown on signals and fatal errors |

## Core

| Path | Purpose |
| ---- | ------- |
| `src/core/config/env.ts` | Zod env schema, `parseEnv()`, `EnvError` lists variable names only |
| `src/core/config/migrate-env.ts` | Migrator-only env: `parseMigrateEnv()`, `MIGRATION_DATABASE_URL` (required in production) else `DATABASE_URL` (ADR 0018) |
| `src/core/config/constants.ts` | API prefix, body limit, rate limit, Redis, health, shutdown, quiz/reward/guest/course/certificate/PRO/shop/content-cache/`legal_en`/YouTube/search/ticker/landing constants, log redact paths (incl. `code`) |
| `src/core/config/ranks.ts` | `RANKS`, `RANK_KEYS`, `getRankForXp()` (12 Uzbek ranks from 0 to 8000 XP) |
| `src/core/config/articles.ts` | `ARTICLE_CATEGORY_KEYS` (11), `ARTICLE_CATEGORIES` (default topic + uz/ru/en labels), `ARTICLE_LEGACY_CATEGORY_MAP`, reading speed (120 wpm), field limits, cache/rate/body constants |
| `src/core/config/duels.ts` | Duel constants (`DUEL_QUESTION_COUNT` 25, link TTL 7 d, slug regex, name max 60, 10/h create limit, paging `10`/`50`), live duel constants (30 s round, 15 min waiting TTL, 3 s countdown, 1 s inter-round, 30 s reconnect, `mhp:duel:` / `mhp:duel:user:` Redis keys), Socket.IO constants (`/socket.io`, 4 kB buffer, 25 s / 20 s ping, 20/min IP handshakes, 3 sockets/user, 10 events/s, 3 violations/60 s) |
| `src/core/logger/logger.ts` | pino with explicit redact paths, `serializeRequest` (path without query); pino-pretty in development |
| `src/core/http/app-error.ts` | `ERROR_STATUS` code-to-status map (incl. `STAGE_LOCKED` 403, `PROFILE_NAME_REQUIRED` 409, `PRO_CODE_ALREADY_USED` 409, `NOT_ENOUGH_COINS` 409, `GONE` 410, `PRO_CODE_INVALID` 422, `SLUG_LOCKED` 422, `LIVE_UNAVAILABLE` 503), `AppError`, `toErrorBody()` |
| `src/core/http/error-handler.ts` | Maps body-parser errors (413, 400, 415) and AppError; anything else logged 500 with generic message |
| `src/core/http/validate.ts` | `validate({ params, query, body })`: Zod parse, 422 `VALIDATION_ERROR` with issues, replaces parsed parts |
| `src/core/http/not-found.ts` | 404 `NOT_FOUND` |
| `src/core/http/ssr-request.ts` | `isSsrRequest(req, trustProxy)`: picks the server-rendering rate limit bucket |
| `src/core/http/rate-limit.ts` | `createRateLimit()`: express-rate-limit, draft-8 headers, 429 `RATE_LIMITED` |
| `src/core/http/require-same-origin.ts` | `createRequireSameOrigin(appUrl)`: enforces `Origin` matching `APP_URL` (403 `FORBIDDEN`) |
| `src/core/http/graceful-shutdown.ts` | `createShutdown()`: close HTTP then closers (Redis), timeout, exit code |
| `src/core/db/client.ts` | `createDatabase()`: pg pool with timeouts, Drizzle handle, `ping()`, `close()` |
| `src/core/db/migrate.ts` | Compiled migrator run by `npm run db:migrate:prod` (`dist/core/db/migrate.js`) during release, as `myhuquqpro_owner` via `migrate-env.ts` |
| `src/core/db/roles.db.test.ts` | Runs `deploy/postgres/roles.sql` on a fresh db; app role gets 42501 on schema changes and `audit_log` tampering |
| `src/core/db/types.ts` | Shared DB types (`I18nText` and column helpers) |
| `src/core/db/tx.ts` | `withTx()`, `Tx`, `Executor`, `RootDatabase` |
| `src/core/db/errors.ts` | `PG_ERROR` codes, `isPgError()` |
| `src/core/db/schema/` | `accounts.ts`, `content.ts`, `activity.ts`, `pro.ts`, `audit.ts`; see [database](../architecture/database.md) |
| `src/core/db/migrations/` | `0000_init.sql`, `0001_audit_log_append_only.sql`, `0002_complete_thor_girl.sql`, `0003_search_trgm.sql` (`pg_trgm`, 5 GIN trigram indexes), `0004_perf_indexes.sql` (6 partial/composite B-tree indexes + `plpgsql` `mhp_normalize()`), drizzle `meta/` |
| `src/core/cache/redis.ts` | `createRedis()`: optional ioredis handle, background reconnect with backoff, `ping()` with timeout, `close()` |
| `src/core/cache/cache.ts` | `createCache()`: `getOrSet()`, `invalidateKey()`, `invalidate()` with protected `mhp:duel:` prefix guard; unit tests |
| `src/core/cache/keys.ts` | `CACHE_KEYS`, `CACHE_PREFIXES`, `CACHE_TTL`, key builders (`questionIdsCacheKey`, `questionTopicsCacheKey`, `examPoolCacheKey`, `articleListCacheKey`, `articleSlugCacheKey`, `courseLecturesCacheKey`, `landingCacheKey`, `searchCacheKey`); unit tests |
| `src/core/cache/json-cache.ts` | `readJsonCache()`, `writeJsonCache()`, `invalidateCache()`, `invalidateCacheByPrefix()` (SCAN + UNLINK) with Zod validation and timeout |
| `src/core/cache/rate-limit-store.ts` | `FallbackRateLimitStore`: Redis Lua counter, memory fallback on missing, not ready or 300 ms timeout |
| `src/core/cache/with-timeout.ts` | `withTimeout()`, `TimeoutError` |
| `src/core/attempts/` | `policy.ts` (`AttemptPolicy`, `AttemptRewardsHook`, `computePercent()`, `computeGrade()`, `ATTEMPT_GRADES`), `shuffle.ts` (`shuffle()`, `shuffleOptionOrder()`), `select-questions.ts` (`selectUnseenFirst()`, `selectEvenlyByTopic()` for the demo), `question-pool.ts` (`loadCachedQuestionPool`, `loadCachedTopicQuestionPool`), `user-level.ts` (`findUserLevel()`, [ADR 0019](../decisions/0019-certificate-level.md)) |
| `src/core/pro/is-pro-active.ts` | `isProActive(user, now)`: active PRO check (`role === 'admin'` or `proUntil > now`) |
| `src/core/auth/` | `password.ts` (argon2id), `tokens.ts` (HS256 JWT + SHA-256 opaque hash), `cookies.ts` (`mhp_access`/`mhp_refresh`), `refresh.ts` (rotation + reuse revoke), `google.ts`, `active-user.ts`, `session-user.ts` (`sessionUserSchema`, `toSessionUser`, `loadSessionUser` adds `level`), `guards.ts` (`requireAuth`, `requireAdmin`, `optionalAuth`) |
| `src/core/admin/` | Shared admin content kit: `content-schema.ts` (reorder body, uuid params, bounded i18n), `ordered-content.ts` (`OrderedService`: list, create, patch, remove, reorder in one transaction with audit, revalidate, advisory lock), `ordered-router.ts` (`createOrderedRouter`); used by cheatsheet, laws, legal terms, collocations, consulting cases, videos, shop |
| `src/core/config/{admin,admin-content,questions,site}.ts` | Admin limits (300/min, page sizes, PRO days 1-3650, audit page 50), ticker/landing/shop limits, question import limits, `LANDING_SLUGS` and `DEFAULT_TICKER_LINES` |
| `src/core/audit/write-audit.ts` | `writeAudit(tx, entry)` appends `audit_log` row inside transaction |
| `src/core/mail/` | `mailer.ts` (nodemailer SMTP or memory transport), `templates.ts` (uz/ru/en password reset email) |
| `src/core/revalidate/revalidate.ts` | `createRevalidator({ url, secret, logger })`: posts `{ tags }` to `REVALIDATE_URL` with `x-revalidate-secret` (2 s timeout, 1 retry, logs failure) |
| `src/core/revalidate/tags.ts` | `revalidationTags(entity, { slug, previousSlug })`: entity to front cache tags (article, video, lecture, cheatsheet, laws, legalTerm, collocation, case, topic, landing, shop, ticker) |
| `src/core/realtime/` | `socket-server.ts` (`/socket.io`, 4 kB max buffer, 25 s / 20 s ping), `socket-auth.ts` (`Origin` = `APP_URL`, 20/min IP limit, `mhp_access` cookie JWT + active user check, 3 sockets/user, disconnect at token `exp`), `socket-rate-limit.ts` (10 events/s, 3 violations/60 s disconnect); unit tests |

## Modules

| Path | Purpose |
| ---- | ------- |
| `src/modules/health/` | `GET /api/health/live` `{ status }`, `GET /api/health/ready` `{ status, redis, postgres }`, `no-store`; routes, controller, service, schema, tests |
| `src/modules/auth/` | `POST /api/auth/{register,login,google,refresh,logout,password/forgot,password/reset}`, rate limits, `no-store`, audit; routes, controller, service, repository, schema, unit + DB tests |
| `src/modules/users/` | `GET /api/auth/me` and `PATCH /api/me` (`name`, `locale`), `no-store`; routes, controller, service, repository, schema, unit + DB tests |
| `src/modules/topics/` | `GET /api/topics` (`practiceCount`, Redis `mhp:topics:list` 1 h); routes, controller, service, repository, schema, unit + DB tests |
| `src/modules/exams/` | `exam.policy.ts`, `exam.service.ts`, `exam.repository.ts`: national exam policy (`32 y1 + 1 y2 set + 10 open` = 45 questions, 90 min, PRO gate, Redis `mhp:exams:pool:{y1,y2,open}` 1 h); unit + DB tests |
| `src/modules/practice/` | `/api/attempts*` (`attempts.*`, `policies/{demo,practice,notebook}.ts`, `lib/{normalize-answer,grade}.ts`, re-exports of `shuffle`/`select-questions`), `/api/me/notebook*` (`notebook.*`), `/api/me/results` (`results.*`); unit + DB tests |
| `src/modules/progress/` | `rewards.service.ts` (idempotent `ledger`, coins/XP, `best_percent`/`best_grade`), `GET /api/leaderboard` (`leaderboard.*`, Redis `mhp:progress:leaderboard:top10` 30 s); unit + DB tests |
| `src/modules/course/` | `/api/course*`, `/api/certificates/:code` (30/min per IP), `/api/me/certificates`, `course.policies.ts` (`course_s2`/`course_s3`), `certificate-code.ts`, Redis `mhp:course:lectures:*` 1 h; routes, controller, services, repositories, schema, unit + DB tests |
| `src/modules/pro/` | `POST /api/pro/redeem` (5 / 15 min per user + per IP), `POST /api/pro/buy-with-coins` (10/min per user, idempotent `requestId`), `pro-code.ts` (`XXXX-XXXX-XXXX`, SHA-256 + hint), `createCode`, `isActive`; routes, controller, service, repository, schema, unit + DB tests |
| `src/modules/shop/` | `GET /api/shop` (`{ items }`, Redis `mhp:shop:list` 1 h, `invalidateShopCache`); routes, controller, service, repository, schema, unit + DB tests |
| `src/modules/articles/` | `GET /api/articles{,/:slug}` (Redis `mhp:articles:{list,slug}:*` 600 s), `/api/admin/articles*` (`requireAdmin`, `Origin`, 60/min, audit + revalidate), `articles.markdown.ts` (`markdown-it` `html: false` + `sanitize-html` allowlist + TOC + reading time); routes, admin routes, controller, service, repository, schema, unit + DB tests |
| `src/modules/media/` | `GET /api/videos?topic&size` and `GET /api/lectures?size` (Redis `mhp:{videos,lectures}:all` 600 s), `youtube.ts` (`parseYoutubeId`); routes, controller, service, repository, schema, unit + DB tests |
| `src/modules/cheatsheets/` | `GET /api/cheatsheet?size` (Redis `mhp:cheatsheet:all` 600 s); routes, controller, service, repository, schema, unit + DB tests |
| `src/modules/consulting/` | `GET /api/consulting?size` and `GET /api/laws?size` (Redis `mhp:{consulting,laws}:all` 600 s); routes, controller, service, repository, schema, unit + DB tests |
| `src/modules/legal-english/` | `GET /api/legal-english?size` (terms + collocations, Redis `mhp:legal-english:all` 600 s), `legal-english.questions.ts` (`syncLegalEnglishQuestions()`, 50 `le_<id>` MCQs), `legal-english.kind-policy.ts` (`legal_en`: 15 items, guest-open, no best score update); routes, controller, service, repository, schema, unit + DB tests |
| `src/modules/admin/` | `admin.router.ts` (`createAdminRouter`: `no-store`, `requireAuth`, `requireAdmin`, `Origin` check on writes, 300/min per admin, mounts domains + audit log), `audit-log.{routes,service,repository,schema}.ts` (keyset), `cache-invalidation.db.test.ts`; DB tests |
| `src/modules/questions/` | Admin only: CRUD (soft delete), `questions.import.ts` (dry run + all-or-nothing upsert), export, mapper; routes, controller, service, repository, schema, DB tests |
| `src/modules/lectures/` | Admin only: lecture CRUD + reorder per topic (public `GET /api/lectures` stays in `media`); routes, service, repository, schema, DB tests |
| `src/modules/site/` | Public `GET /api/landing{,/:slug}` (`landing.{routes,service,schema}.ts`, Redis `mhp:landing:{list,<slug>}` 1 h, `invalidateLandingCache`) and `GET /api/ticker` (`ticker.{routes,service,schema,lib}.ts`, Redis `mhp:site:ticker` 300 s, `parseTickerLine()`/`sanitizeTickerUrl()`) + admin landing pages (PATCH, invalidates cache) and ticker (PUT, reset) over `site_settings`; unit + DB tests |
| `src/modules/search/` | `GET /api/search?q&locale` (30/min per IP, Redis `mhp:search:*` 60 s, `pg_trgm` over `questions`/`cheatsheet_items`/`laws`/`articles`/`legal_terms`, IDs/titles/links only); routes, controller, service, repository, schema, unit + DB tests |
| `src/modules/duels/` | `POST /api/duels`, `GET /api/duels/:slug`, `POST /api/duels/:slug/join`, `GET /api/me/duels` (link + live; 503 `LIVE_UNAVAILABLE`), `duels.kind-policy.ts`, `duels.picker.ts`, `duels.outcome.ts`, `live/` (`live.events.ts`, `live.engine.ts`, `live.state.ts` Redis/memory, `live.timers.ts`, `live.service.ts`, `live.gateway.ts`; `live.gateway.resilience.test.ts`); routes, controller, service, repository, schema, unit + DB + Socket.IO integration tests (gateway rig in `tests/helpers/live-gateway-rig.ts`) |

Admin files per module: `<domain>.admin.{routes,schema,repository,service,controller}.ts` plus `*.admin.db.test.ts`, present in `users` (block/unblock, PRO grant via `pro`), `pro` (`pro.admin.*`, `pro.admin-grant.service.ts`: codes, revoke, grant), `topics`, `articles` (routes), `media` (videos), `cheatsheets`, `consulting` (cases + laws), `legal-english` (terms + collocations), `shop`. Endpoints: [api.md](../architecture/api.md#admin-admin). Test rig: `tests/helpers/admin-content-rig.ts`.

## Seed and scripts

| Path | Purpose |
| ---- | ------- |
| `scripts/extract-legacy.ts` | One-time acorn AST extractor from `legacy/` into `seed/content/*.json` |
| `scripts/e2e-server.ts` | `npm run e2e:server`: isolated `mhp_e2e` DB, seeded content + dev accounts, live Socket.IO gateway, `E2E_TRUST_PROXY` (0 or 1, local only), `x-e2e-client-ip` header (own per-IP limit bucket per test), mocked Google verifier, memory mail transport, revalidator (`/__e2e/{health,last-mail,grant-pro,create-pro-code,grant-coins,set-name,attempt-answers/:attemptId,seed-video,videos,expire-duel/:slug}`) |
| `load/lib/{config,auth,flows}.js` | Shared k6 config, spread batch login helper, and browse/practice/exam/link-duel flow helpers |
| `load/{browse,practice,exam-finish,link-duel,peak-1000}.js` | k6 load scenarios (100 VU browse/practice, 50 PRO exam, 50 link-duel pairs, 1000 VU mixed peak) |
| `load/live-duel.ts` | Socket.IO load test for 50 concurrent live-duel pairs (create, join, ready, 25 rounds, settle) |
| `seed/schemas.ts` | Zod schemas for all 13 seed files (rejects HTML tags and `<script`) |
| `seed/seed-content.ts` | `npm run seed:content`: validates JSONs, idempotent per-entity transactional upserts (deterministic UUID v5 for UUID-PK tables) + `syncLegalEnglishQuestions()` |
| `seed/seed-owner.ts` | `npm run seed:owner`: upserts `is_owner` admin from `OWNER_EMAIL`/`OWNER_PASSWORD` and promotes `jnbek93@gmail.com` when present |
| `seed/seed-dev.ts` | `npm run seed:dev`: non-prod only; seeds `user@example.uz`, `pro@example.uz`, and owner if configured |
| `seed/seed-load-users.ts` | `npm run seed:load-users` (`--clean`): seeds 1000 load users (100 PRO); requires `ALLOW_LOAD_SEED=true` and non-prod `APP_URL`; unit + DB tests |
| `seed/content/*.json` | 13 extracted legacy content files (1101 extracted + 50 synced `legal_en` questions = 1151 seeded rows; denied to agent reads) |
| `seed/seed-content.test.ts` | Unit tests for seed schemas, counts, question keys, no-HTML and legacy PRO code checks |
| `seed/seed-content.db.test.ts` | DB tests verifying 1151 seeded rows and 0 changes on second run |

## Tests

Unit and route tests sit next to the code as `*.test.ts`. Shared fakes in `tests/helpers/`:

| Path | Purpose |
| ---- | ------- |
| `tests/helpers/test-app.ts` | `buildTestApp()`: real `createApp` with captured logger and optional fake Redis |
| `tests/helpers/fake-redis.ts` | `FakeRedisClient` (ok, fail, hang modes), `fakeRedisHandle()` |
| `tests/helpers/capture-logger.ts` | `captureLogger()` collects JSON log lines; `LEVEL` numbers |
| `tests/helpers/http.ts` | `errorBody()` typed error response |
| `tests/helpers/fake-db.ts` | Fake database handle for unit tests |
| `tests/helpers/db-fixtures.ts` | Row factories for DB tests |

DB tests are `{src,seed}/**/*.db.test.ts`, vitest project `db` (run `npm run test:db`); `unit` is the other project. Setup in `tests/setup/`:

| Path | Purpose |
| ---- | ------- |
| `global-setup.ts` | Migrates `mhp_template` (via `TEST_DATABASE_URL`, testcontainers, or local Postgres) and drops `mhp_template`/`mhp_test_w*` on teardown |
| `postgres.ts` | Resolves DB test target (`TEST_DATABASE_URL`, Docker, or `127.0.0.1:5432` TCP probe) and rewrites DB URLs |
| `db.ts` | Per-worker database, migrations, cleanup between tests |
