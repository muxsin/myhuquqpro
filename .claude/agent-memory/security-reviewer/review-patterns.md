---
name: review-patterns
description: Recurring security findings in MyHuquqPro backend reviews; check these first on every backend diff
metadata:
  type: project
---

Recurring patterns seen in backend reviews (first seen 2026-12-03, plan 002 foundation):

- Prod-unsafe env defaults (TRUST_PROXY now required when NODE_ENV=production, verified 2026-12-09): TRUST_PROXY defaulted to 0 even in production. Behind nginx this collapses every client into one rate-limit bucket (site-wide 429 DoS). Check that prod-critical vars are required when NODE_ENV=production.
- Rate limiter is mounted before pino-http, so 429s are never logged. Check abuse visibility whenever middleware order changes.
- Pino redact paths use `*.x` (one level deep only). pino-http does not log bodies or redact req.url query strings. Flag any route that puts tokens/codes in URLs or logs bodies.
- Health exemption decision: keep /api/health/* under the global per-IP limit; if ever exempted, only by loopback socket address, never req.ip.

Added 2026-12-03, plan 003 database layer:

- drizzle-orm 0.45 wraps failures in DrizzleQueryError whose message, stack and `.params` hold every bound value; `.cause` (pg DatabaseError) `.detail` echoes row values like "Key (email)=(...)". error-handler logs `{ err }` with pino std serializer, so password/token/code hashes and emails reach logs. Fixed in bf96d30 by serializeError + logMethod hook in logger.ts, which only covers the `err` key and single-Error args. Flag any log call that passes an Error under another key (`{ error }`, `{ e }`): pino then dumps enumerable params/query. pg 22P02 messages still echo the input value.
- App connects as the docker POSTGRES_USER (superuser, also table owner). Audit append-only trigger, CHECKs and REVOKEs are bypassable by that role; SQLi would be superuser (COPY PROGRAM). Separate migrator/owner role from a least-privilege app role is an architect item; re-check when deploy/ appears.

**Why:** these are latent until auth/PRO-code/exam modules land, then become real (brute force invisible, tokens in logs).
**How to apply:** re-check each item on every backend diff; escalate once auth routes exist.

Added 2026-12-09, plan 014 live duels (Socket.IO):

- Socket auth runs only at handshake (`socket.data.user`); blocked users, JWT expiry and logout are not re-checked on later events. Accepted as LOW while sockets can only act on duels seated via REST; re-raise if sockets gain broader actions.
- Live duel attempts (kind duel, mode live, status waiting/in_progress) must stay unreachable via REST `/attempts/*` (`assertNotActiveLiveDuelAttempt`, `findLatestActiveAttemptByOwner` excludes duel). Check any new attempt route for this guard; otherwise all 25 questions leak early.
- Socket handshake limit (20/min/IP) uses its own `resolveClientIp`, not Express `req.ip`; keep it in step with TRUST_PROXY semantics.

Added 2026-12-09, plan 015 admin panel:

- Large JSON parsers must run inside the route after auth (fixed cd1f6c2: global parser skips paths listed in `hasRouteParsedBody`, routes parse after guards and limiter). Any new big-limit route must be added to that skip list and parse after requireAdmin.
- Blocking disconnects that user's sockets via `onUserBlocked` → `disconnectUser` (710b28e). It only reaches local sockets; re-check if a Socket.IO Redis adapter or more instances appear.
- robots must list locale-prefixed paths too (`localePrefix: 'as-needed'`), e.g. `/ru/admin`, `/en/admin` (fixed 8b11235).

Added 2026-12-10, plan 020 deployment (VPS):

- Privilege boundary deploy -> postgres/root: anything run by a non-deploy unit (backup.sh as postgres, notify@) must live in a path deploy cannot write or rename. deploy needs write on /srv/myhuquqpro (release.lock, current.next), so /srv/myhuquqpro/bin is swappable unless moved out or the parent is sticky. Server plan 020-deployment-server step 15 contradicted README ownership; re-check whenever deploy/ or the server plan changes.
- Role split done (ADR 0018, reviewed 2026-12-14): myhuquqpro_owner migrates via peer map from OS user deploy; app role DML only, no TEMP. Re-check on every migration: no SECURITY DEFINER functions (PUBLIC keeps EXECUTE by default), new append-only tables need their REVOKE (roles.sql is a manual rerun), extensions created by postgres beforehand.
- Single-DB pg_dump does not carry database ACL or DB owner: a real restore must createdb -O myhuquqpro_owner and rerun roles.sql, else PUBLIC regains CONNECT/TEMP.
- Off-site rclone creds sit on the server (postgres-readable): prefer append-only/object-lock credentials so a server compromise cannot delete off-site backups.
