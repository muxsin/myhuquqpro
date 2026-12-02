# API

Base `/api`. JSON. Errors `{ error: { code, message, details? } }`. Auth by cookie. Lists take `?page&size` (size ≤ 50) or a cursor. Zod schemas in each module's `.schema.ts` are the contract.

## Auth and account

| Method + path | Who | Does |
| ------------- | --- | ---- |
| POST `/auth/register` | guest | email, password (≥ 8), name → session |
| POST `/auth/login` | guest | email, password → session |
| POST `/auth/google` | guest | Google ID token → session |
| POST `/auth/refresh` · `/auth/logout` | any | rotate · revoke |
| POST `/auth/password/forgot` · `/auth/password/reset` | guest | email link · new password |
| GET `/auth/me` | user | user, role, coins, xp, rank, pro_until |
| PATCH `/me` | user | name, locale |
| GET `/me/results` · `/me/notebook?tab=wrong\|saved` | user | results history · notebook |
| PUT/DELETE `/me/notebook/saved/:questionId` | user | star / unstar |

## Tests

| Method + path | Who | Does |
| ------------- | --- | ---- |
| GET `/topics` | any | topics with question counts |
| POST `/attempts` | any (exam: PRO) | `{ kind, topicId?, timerMinutes? }` → attempt with questions, no keys |
| GET `/attempts/:id` | owner of attempt | resume state |
| POST `/attempts/:id/answers` | owner | `{ position, answer }` → practice: correct + explanation; exam: saved |
| POST `/attempts/:id/flag` | owner | toggle flag |
| POST `/attempts/:id/finish` | owner | score, grade, rewards, review |
| GET `/leaderboard` | any | top 10 by XP + my place |

## Course

GET `/course` (progress per topic) · GET `/course/:topicId` (lecture, stages) · POST `/course/:topicId/read` · stage attempts via POST `/attempts` with `course_s2` / `course_s3` · GET `/certificates/:code` (public verify) · GET `/me/certificates`.

## Duel

POST `/duels` `{ mode }` · GET `/duels/:slug` · POST `/duels/:slug/join` · link mode plays through its attempt endpoints · live mode uses Socket.IO ([realtime.md](realtime.md)).

## PRO, shop, content

| Method + path | Who | Does |
| ------------- | --- | ---- |
| POST `/pro/redeem` | user | code → pro_until |
| POST `/pro/buy-with-coins` | user | 5 000 coins → PRO |
| GET `/shop` | any | 15 items |
| GET `/articles` · `/articles/:slug` | any | published only |
| GET `/videos` · `/lectures` · `/cheatsheet` · `/laws` · `/legal-english` · `/consulting` · `/landing/:slug` · `/ticker` | any | cached reads |
| GET `/search?q=` | any | questions, articles, cheatsheet, laws, terms |

## Admin (`/admin/*`, role admin, `Origin` checked, audited)

Users (list, search, block, grant/revoke PRO days) · PRO codes (create → shown once, list, revoke) · questions (CRUD, import/export JSON) · topics · lectures · articles (draft/publish) · videos · cheatsheet · laws · legal terms · consulting cases · landing pages · shop items · ticker · audit log (read).

Every admin write calls the front revalidate route for affected tags.

## Health

GET `/health/live` · GET `/health/ready`.
