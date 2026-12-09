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

- Route-specific large JSON parsers (`mountAdminBodyParsers` in app.admin-domains.ts: articles 256kb, questions import 5mb) are mounted app-wide before auth, so guests can make the server parse big bodies; only the global per-IP limiter runs first. Flag any new big-limit parser not placed after requireAuth/requireAdmin.
- Admin block revokes refresh tokens and guards reload the user (blocked → 401 at once), but open Socket.IO connections are not dropped (see the socket item above).
- robots.ts disallows `/admin/` only; with next-intl `localePrefix: 'as-needed'` the `/ru/admin` and `/en/admin` paths are not covered (noindex meta still set in admin layout).
