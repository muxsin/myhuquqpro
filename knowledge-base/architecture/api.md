# API

Base `/api`. JSON. Errors `{ error: { code, message, details? } }`. Auth by cookie. Lists take `?page&size` (size ≤ 50) or a cursor. Zod schemas in each module's `.schema.ts` are the contract. PRO-gated routes also pass admins ([security.md](security.md)).

## Auth and account

| Method + path | Who | Does |
| ------------- | --- | ---- |
| POST `/auth/register` | guest | `{ name, email, password (≥ 8), locale? }` → `SessionUser` |
| POST `/auth/login` | guest | `{ email, password }` → `SessionUser` |
| POST `/auth/google` | guest | `{ credential }` (Google ID token) → `SessionUser` |
| POST `/auth/refresh` · `/auth/logout` | any | rotate · revoke (`{ ok: true }`) |
| POST `/auth/password/forgot` · `/auth/password/reset` | guest | `{ email }` → `{ ok: true }` · `{ token, password }` → `{ ok: true }` |
| GET `/auth/me` | user | `SessionUser` (`id`, `email`, `name`, `role`, `isOwner`, `locale`, `proUntil`, `coins`, `xp`, `rank`, `attemptsCount`, `bestPercent`, `bestGrade`, `level`); `level`: `{ percent, grade } \| null`, the best finished `demo` or `exam` attempt, retries excluded, `grade` incl. `not_ready` |
| PATCH `/me` | user | `{ name?, locale? }` → `SessionUser` |
| GET `/me/results?cursor` | user | finished attempts newest first, 20/page (`{ items, nextCursor }`) |
| GET `/me/notebook?tab&page&size` | user | `tab=wrong\|saved`, `page`, `size` ≤ 50 → `{ items, counts: { wrong, saved }, page, size }` (keys redacted if unattempted or in an active attempt) |
| PUT/DELETE `/me/notebook/saved/:questionId` | user | `{ saved }` (`PUT` requires seen question; 403 if unseen) |
| DELETE `/me/notebook/wrong/:questionId` · `/me/notebook?tab=wrong\|saved` | user | `{ ok: true }` · `{ cleared }` |
| GET `/me/duels?page&size` | user | `no-store`; `page` ≥ 1 (default 1), `size` ≤ 50 (default 10) → `200 { items, total, page, size }`; `MyDuelItem`: `slug`, `mode`, `status`, `mySeat`, `myAttemptId`, `myCorrectCount`, `myDurationMs`, `opponentName`, `opponentCorrectCount`, `opponentDurationMs`, `result`, `questionCount`, `createdAt`, `expiresAt`, `finishedAt` |

## Tests

| Method + path | Who | Does |
| ------------- | --- | ---- |
| GET `/topics` | any | `{ topics }` with `practiceCount` (Redis cached 1 h) |
| POST `/attempts` | any (exam: PRO) | `{ kind, topicId?, timerMinutes?, source?, retryOf? }` → `AttemptView` (`serverNow`, `deadlineAt`, items with `isSaved` & `section`, no keys; exam: 401/403 `PRO_REQUIRED`, fixed 90 min, 45 items from `mhp:exams:pool:{y1,y2,open}`; `legal_en`: guest-open, `practice` mode, no timer, 15 items from bank `legal_en`, skips `bestPercent`/`bestGrade`; `duel` rejected with 422 `VALIDATION_ERROR`) |
| GET `/attempts/active` | any | `{ attempt: AttemptView \| null }` (guests by `mhp_guest` cookie) |
| GET `/attempts/:id` | owner of attempt | `AttemptView` (unfinished items omit keys/explanation; finished includes `topicBreakdown` + review keys; `duel: { slug } \| null` when `kind === 'duel'`) |
| POST `/attempts/:id/answers` | owner | `{ position, answer }` → practice: `{ position, answeredAt, isCorrect, correctIndex, displayAnswer, explanation }`; exam: `{ saved: true, position, answeredAt }` (`answer: null` clears) |
| POST `/attempts/:id/flag` | owner | `{ position }` → `{ position, flagged }` |
| POST `/attempts/:id/finish` | owner | `AttemptView` (score, grade, rewards, `topicBreakdown`, review, `certificateCode?` on `course_s3` ≥ 90%) |
| GET `/leaderboard` | any | `{ items, myPlace }` (top 10 by XP, cached 30 s, + signed-in row) |

## Course

| Method + path | Who | Does |
| ------------- | --- | ---- |
| GET `/course` | any (`optionalAuth`) | `{ topics }` (with `progress` and `certificateCode` when signed in) |
| GET `/course/:topicId` | any (`optionalAuth`) | `{ topic, lectures (heading + body), progress, stages, certificateCode }` (`{ topic, lectures }` cached 1 h `mhp:course:lectures:${topicId}`) |
| POST `/course/:topicId/read` | user | `{ progress }` (idempotent read mark) |
| POST `/attempts` (`course_s2` \| `course_s3`) | user | `course_s2`: 15 items, practice mode, no timer, needs `readAt` (403 `STAGE_LOCKED`); `course_s3`: 20 items, exam mode, 12 min, needs `s2Best` >= 80 (403 `STAGE_LOCKED`) and non-empty `user.name` (409 `PROFILE_NAME_REQUIRED`); >= 90% on finish issues `MHP-XXXX-XXXX` cert (1/user/topic) |
| GET `/certificates/:code` | any | `{ publicCode, holderName, topicId, topicName, percent, grade, issuedAt }` (normalized uppercase `MHP-XXXX-XXXX`, 30/min per IP, 404/422) |
| GET `/me/certificates` | user | `{ items }` newest first (`id`, `publicCode`, `topicId`, `topicName`, `attemptId`, `holderName`, `percent`, `grade`, `issuedAt`) |

## Duel

All endpoints require auth and set `Cache-Control: no-store`.

| Method + path | Who | Does |
| ------------- | --- | ---- |
| POST `/duels` | user | `{ mode: 'link' \| 'live' }` (10/h per user) → `201 { slug, attemptId }` (25 unseen-first active `practice` MCQs; `link`: 7 d TTL, seat 1 + `duel` attempt; `live`: 15 min TTL, `seconds_per_question` 30, `attemptId` `null` until countdown); 401 `UNAUTHORIZED`, 409 `DUEL_ALREADY_ACTIVE` (2nd active `live` duel), 422 `VALIDATION_ERROR`, 429 `RATE_LIMITED`, 503 `LIVE_UNAVAILABLE` (`live`) |
| GET `/duels/:slug` | user | lazily expires past-due `waiting` duels → `200 { slug, mode, status, questionCount, expiresAt, finishedAt, seats: [{ seat, name, finished, correctCount, durationMs, result }], me: { seat, attemptId } \| null }` (creator stats `null` until finished; no keys); 401, 404, 422 |
| POST `/duels/:slug/join` | user | reserves seat 2 (`link`: creates `duel` attempt + `status -> 'in_progress'`; `live`: `attemptId` `null`, attempts created at countdown end); repeat join by seat 2 returns existing `{ slug, attemptId }` → `200 { slug, attemptId }`; 401, 403 creator, 404, 409 (seat 1 unfinished / seat 2 taken / not `waiting`; `DUEL_ALREADY_ACTIVE` for a 2nd active `live` duel), 410 `GONE` (expired), 422, 503 `LIVE_UNAVAILABLE` (`live`) |

Link mode plays through `/attempts/:id` (`kind: 'duel'`, `mode: 'exam'`, no timer; `onFinish` settles seat score/duration and winner). Live mode uses Socket.IO ([realtime.md](realtime.md)).

## PRO, shop, content

| Method + path | Who | Does |
| ------------- | --- | ---- |
| POST `/pro/redeem` | user | `{ code }` (`no-store`, 5 / 15 min per user + IP) → `{ proUntil, days }`; 401 `UNAUTHORIZED`, 409 `PRO_CODE_ALREADY_USED`, 422 `PRO_CODE_INVALID`, 429 `RATE_LIMITED` |
| POST `/pro/buy-with-coins` | user | `{ requestId }` (uuid, `no-store`, 10/min per user, idempotent `ledger` `pro_purchase`) → `{ proUntil, coins, days }` (-5 000 coins, +30 d); 401 `UNAUTHORIZED`, 409 `NOT_ENOUGH_COINS`, 422 `VALIDATION_ERROR`, 429 `RATE_LIMITED` |
| GET `/shop` | any | `{ items }` (`id`, `category`, `title`, `description`, `priceUzs`, `position`; active by `position`, Redis `mhp:shop:list` 1 h) |
| GET `/articles?category&page&size&locale` | any | published non-deleted cards (`publishedAt desc`, `size` ≤ 50, `Accept-Language`/`?locale` fallback `uz`, Redis `mhp:articles:list:*` 600 s) → `{ items, page, size, total }` |
| GET `/articles/:slug?locale` | any | published `{ article (sanitized html, toc, readingMinutes), related (≤ 3 same-category) }` (Redis `mhp:articles:slug:*` 600 s; 404 on draft/deleted) |
| GET `/videos?topic&size` | any | `{ items }` (active by `position`, `size` ≤ 50; optional `topic` filter 404 if missing, 422 on bad `topic`/`size`; Redis `mhp:videos:all` 600 s) |
| GET `/lectures?size` | any | `{ items }` (`topicId`, `topicName`, `sort`, `paragraphs: [{ position, heading, body }]`; owned by `media`, Redis `mhp:lectures:all` 600 s) |
| GET `/cheatsheet?size` | any | `{ items }` (`id`, `position`, `topic`, `metric`, `rule`; Redis `mhp:cheatsheet:all` 600 s) |
| GET `/laws?size` | any | `{ items }` (`id`, `position`, `number`, `title`, `url`; Redis `mhp:laws:all` 600 s) |
| GET `/legal-english?size` | any | `{ terms, collocations }` (`size` ≤ 50 slices `terms`; Redis `mhp:legal-english:all` 600 s) |
| GET `/consulting?size` | any | `{ cases }` (`id`, `position`, `badge`, `title`, `solution`; Redis `mhp:consulting:all` 600 s) |
| GET `/search?q&locale` | any | `q` 2–100 chars (trimmed), `locale` (`uz\|ru\|en`, else `Accept-Language` fallback `uz`), 30/min per IP, Redis `mhp:search:<locale>:<q>` 60 s → `{ questions (≤ 5, practice/active only, no keys), cheatsheet (≤ 4), laws (≤ 4), articles (≤ 3, published), terms (≤ 4) }` |
| GET `/landing` | any | `{ items }` (6 fixed landing pages in `LANDING_SLUGS` order, Redis `mhp:site:landing:list` 1 h) |
| GET `/landing/:slug` | any | `{ item }` (`slug` ≤ 80 chars `[a-z0-9-]`, Redis `mhp:site:landing:<slug>` 1 h; 404 unknown slug, 422 invalid slug) |
| GET `/ticker` | any | `{ lines: { text, url \| null }[] }` (`http(s)://` URLs re-validated on read; `[]` when unset; Redis `mhp:site:ticker` 300 s) |

## Admin (`/admin/*`, role admin, `Origin` === `APP_URL` on writes → 403, `no-store`, 300/min per admin, audited)

Writes run in a transaction with one `audit_log` row, then clear caches and call front revalidate for the entity's tags (`core/revalidate/tags.ts`). Lists are `{ items, page, size, total }`.

| Area | Paths |
| ---- | ----- |
| Users | GET `/admin/users?q&role&status&page&size` · POST `/:id/block` · `/:id/unblock` (403 for self and for the owner) · `/:id/pro { action: grant \| revoke, days 1-3650 }` (revoke writes `pro_events.days` as minus the whole days actually removed, rounded up) |
| PRO codes | POST `/admin/pro-codes` (plaintext shown once) · GET `?status&page` · POST `/:id/revoke` |
| Questions | GET `/admin/questions?topic&bank&type&q&active&page` · GET/POST/PATCH/DELETE `/:id` (bank `legal_en` read-only; `open` may have `displayAnswer` null) · POST `/import?dryRun` (5 MB, 2 000 items; real import 5/h, dry run 30/h; real import with errors → 422 and writes nothing) · GET `/export?topic&bank` |
| Topics, lectures | `/admin/topics` GET, POST, PATCH, DELETE (409 while in use) · `/admin/lectures` CRUD + POST `/reorder` per topic |
| Articles | GET `/admin/articles?status&q&page&size` (`slugLocked`) · GET `/:id` · POST `/` (201) · PATCH `/:id` (422 `SLUG_LOCKED` after publish) · POST `/:id/publish` · `/:id/unpublish` · DELETE `/:id` (soft) · POST `/preview` (`{ markdown }`); writes 60/min, 256 KB body |
| Ordered content | `/admin/{videos,cheatsheet,laws,consulting,legal-english/terms,legal-english/collocations}`: GET, POST, PATCH `/:id`, DELETE `/:id`, POST `/reorder { ids }` (hard delete with `before` snapshot) |
| Landing, shop, ticker | PATCH `/admin/landing-pages/:slug` (6 fixed slugs) · `/admin/shop` GET, PATCH `/:id`, POST `/reorder` (no create or delete) · GET/PUT `/admin/ticker { lines: 1-10 of { text (i18n), url? } }` · POST `/admin/ticker/reset` |
| Audit log | GET `/admin/audit-log?actorId&entity&action&from&to&cursor` (keyset, 50) |

## Health

GET `/health/live` · GET `/health/ready`.
