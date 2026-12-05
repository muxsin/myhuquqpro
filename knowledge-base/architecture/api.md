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
| GET `/auth/me` | user | `SessionUser` (`id`, `email`, `name`, `role`, `isOwner`, `locale`, `proUntil`, `coins`, `xp`, `rank`, `attemptsCount`, `bestPercent`, `bestGrade`) |
| PATCH `/me` | user | `{ name?, locale? }` → `SessionUser` |
| GET `/me/results?cursor` | user | finished attempts newest first, 20/page (`{ items, nextCursor }`) |
| GET `/me/notebook?tab&page&size` | user | `tab=wrong\|saved`, `page`, `size` ≤ 50 → `{ items, counts: { wrong, saved }, page, size }` (keys redacted if unattempted or in an active attempt) |
| PUT/DELETE `/me/notebook/saved/:questionId` | user | `{ saved }` (`PUT` requires seen question; 403 if unseen) |
| DELETE `/me/notebook/wrong/:questionId` · `/me/notebook?tab=wrong\|saved` | user | `{ ok: true }` · `{ cleared }` |
| GET `/me/duels?page` | user | my duels: opponent, scores, result, status |

## Tests

| Method + path | Who | Does |
| ------------- | --- | ---- |
| GET `/topics` | any | `{ topics }` with `practiceCount` (Redis cached 1 h) |
| POST `/attempts` | any (exam: PRO) | `{ kind, topicId?, timerMinutes?, source?, retryOf? }` → `AttemptView` (`serverNow`, `deadlineAt`, items with `isSaved` & `section`, no keys; exam: 401/403 `PRO_REQUIRED`, fixed 90 min, 45 items from `mhp:exams:pool:{y1,y2,open}`) |
| GET `/attempts/active` | any | `{ attempt: AttemptView \| null }` (guests by `mhp_guest` cookie) |
| GET `/attempts/:id` | owner of attempt | `AttemptView` (unfinished items omit keys/explanation; finished includes `topicBreakdown` + review keys) |
| POST `/attempts/:id/answers` | owner | `{ position, answer }` → practice: `{ position, answeredAt, isCorrect, correctIndex, displayAnswer, explanation }`; exam: `{ saved: true, position, answeredAt }` (`answer: null` clears) |
| POST `/attempts/:id/flag` | owner | `{ position }` → `{ position, flagged }` |
| POST `/attempts/:id/finish` | owner | `AttemptView` (score, grade, rewards, `topicBreakdown`, review) |
| GET `/leaderboard` | any | `{ items, myPlace }` (top 10 by XP, cached 30 s, + signed-in row) |

## Course

GET `/course` (progress per topic) · GET `/course/:topicId` (lecture paragraphs as heading + body, stage state, `certificateCode`) · POST `/course/:topicId/read` · stage attempts via POST `/attempts` with `course_s2` / `course_s3` (403 `STAGE_LOCKED` out of order) · GET `/certificates/:code` (public verify, 30/min per IP) · GET `/me/certificates`.

## Duel

POST `/duels` `{ mode }` (live without Redis: 503 `LIVE_UNAVAILABLE`) · GET `/duels/:slug` · POST `/duels/:slug/join` · link mode plays through its attempt endpoints · live mode uses Socket.IO ([realtime.md](realtime.md)).

## PRO, shop, content

| Method + path | Who | Does |
| ------------- | --- | ---- |
| POST `/pro/redeem` | user | `{ code }` → pro_until; 422 `PRO_CODE_INVALID`, 409 `PRO_CODE_ALREADY_USED` |
| POST `/pro/buy-with-coins` | user | `{ requestId }` (uuid, ledger `ref_id`) → 5 000 coins for PRO; 409 `NOT_ENOUGH_COINS` |
| GET `/shop` | any | 15 items |
| GET `/articles` · `/articles/:slug` | any | published only |
| GET `/videos` · `/lectures` · `/cheatsheet` · `/laws` · `/legal-english` · `/consulting` · `/landing/:slug` · `/ticker` | any | cached reads; `/lectures` is owned by `media`, `course` reuses its service |
| GET `/search?q=` | any | questions, articles, cheatsheet, laws, terms |

## Admin (`/admin/*`, role admin, `Origin` checked on writes, audited)

| Area | Paths |
| ---- | ----- |
| Users | GET `/admin/users?q&role&status&page&size` · POST `/:id/block` · `/:id/unblock` · `/:id/pro { action: grant \| revoke, days }` |
| PRO codes | POST `/admin/pro-codes` (plaintext shown once) · GET `?status&page` · POST `/:id/revoke` |
| Questions | GET `/admin/questions?topic&bank&type&q&active&page` · GET/POST/PATCH/DELETE `/:id` · POST `/import?dryRun` · GET `/export?topic&bank` |
| Topics, lectures | `/admin/topics` (POST, PATCH; DELETE 409 while in use) · `/admin/lectures` CRUD + reorder per topic |
| Articles | GET `/admin/articles?status&q&page` · GET/PATCH/DELETE `/:id` · POST `/` · POST `/:id/publish` · `/:id/unpublish` · POST `/preview` |
| Simple content | `/admin/{videos,cheatsheet,laws,legal-terms,collocations,consulting}` CRUD + POST `/reorder { ids }` |
| Landing, shop, ticker | PATCH `/admin/landing-pages/:slug` · `/admin/shop` PATCH, active toggle, reorder · PUT `/admin/ticker` · POST `/admin/ticker/reset` |
| Audit log | GET `/admin/audit-log?actorId&entity&action&from&to&cursor` (keyset, 50) |

Every admin write calls the front revalidate route for affected tags.

## Health

GET `/health/live` · GET `/health/ready`.
