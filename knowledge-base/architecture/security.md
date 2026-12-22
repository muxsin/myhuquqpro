# Security model

Security wins over speed and convenience.

## Every route

- Zod validation of params, query and body; unknown fields stripped.
- `requireAuth` / `requireAdmin` where needed. Ownership checks: a user reads and writes only their own attempts, results and profile.
- PRO checks pass when `pro_until > now()` or role is admin (`isProActive`; missing/expired returns 403 `PRO_REQUIRED`, guests 401 `UNAUTHORIZED`).
- Tests: success, 401, 403, 404, 422, and abuse (other users' ids, oversized input, double submit).

## Auth

- argon2id passwords, min 8 chars. Generic "wrong email or password".
- Global API limit: `RATE_LIMIT_PER_MINUTE` per IP (600 in production, key `ip:<address>`; the prefix stops a forged address from equalling another key). Server rendering has its own bucket (key `ssr`, 12 000/min): `TRUST_PROXY > 0`, GET or HEAD, loopback socket, no `X-Forwarded-For`. So every nginx `proxy_pass` must set `X-Forwarded-For $remote_addr`.
- nginx page limits per IP (IPv6 per /64): pages 10 r/s, prefetches 20 r/s, burst 200, then 429 (`deploy/nginx/conf.d/myhuquqpro-limits.conf`). `/api/`, `/socket.io/` and redirects: 30 r/s, burst 200.
- Flood ban: 1000 rejected requests in 1 min from one IP drops ports 80 and 443 for that IP for 1 h, longer on repeat, up to 1 week (`deploy/fail2ban/myhuquqpro-flood.local`; the server's own addresses are in `ignoreip`). Needs `limit_req_log_level error`; has no effect on visitors that come through a Cloudflare proxy.
- Login rate limit: 10 failures per 15 min per IP + email. Password reset: 3 per hour per email, same response whether the email exists or not.
- Sessions per [ADR 0003](../decisions/0003-sessions.md). Logout revokes the refresh family.
- Google ID token verified for audience, issuer, expiry, `email_verified`. Linking Google onto a matching verified email clears `passwordHash`, invalidates unused resets, and revokes existing refresh sessions ([ADR 0011](../decisions/0011-auth-providers.md)).
- `PasswordResetView` strips `?token=` from the browser URL via `history.replaceState` once captured.

## Cheating and abuse

- Correct answers never reach the client before the answer is submitted ([ADR 0008](../decisions/0008-server-side-scoring.md)). `PUT /me/notebook/saved/:questionId` requires `user_question_state.seen_at` (403 if unseen), and `GET /me/notebook` redacts `correctIndex`, `displayAnswer`, and `explanation` while unattempted or inside an active attempt.
- Exam time and attempt deadlines enforced by the server (`ATTEMPT_DEADLINE_GRACE_SECONDS` = 10 s). Attempt create (20/min) and answer (60/min) endpoints rate-limited per user or `req.ip` (guests).
- Coin and XP changes are idempotent: unique `ledger (user_id, reason, ref_id)`, so a replayed request awards or debits nothing. `best_percent`/`best_grade` update only for `BEST_SCORE_KINDS` (`demo`, `practice`, `exam`, `course_s2`, `course_s3`), not `notebook`/`duel`/`legal_en`.
- Guests are tracked by `mhp_guest` (`httpOnly`, `Path=/api`, `SameSite=Lax`, 30 days; stored as SHA-256 `guest_token_hash`, max 128 chars). Guest attempts earn no ledger, notebook, or history rows and are deleted after 7 days.
- PRO codes hashed, redemption rate-limited ([ADR 0009](../decisions/0009-pro-codes.md)).
- Admin API: `requireAdmin`, `Origin` check on writes, 300/min per admin, one audit row per write, plaintext codes never stored or logged. Admins cannot block themselves or the owner. Block also disconnects that user's sockets on the same process only; with more than one API process it needs a shared Socket.IO adapter. Revoke is allowed for blocked users, grant is not. Rules in [ADR 0017](../decisions/0017-admin-panel.md).

## Web

- Page CSP is set by `front/proxy.ts` (`shared/config/csp.ts`) with a per-request nonce: self, Google Identity, Google Analytics, `connect-src` with `NEXT_PUBLIC_API_URL` and `NEXT_PUBLIC_SOCKET_URL` (`http(s)` + `ws(s)`), `img-src i.ytimg.com`, `frame-src www.youtube-nocookie.com www.muxsinjon.uz`. No inline scripts without the nonce.
- API headers are set by helmet; Next sets baseline security headers in `next.config.ts` (`X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, `X-Frame-Options`). nginx adds no conflicting headers.
- Cookies `mhp_access` (`Path=/`, scoped so both `/api` and `/socket.io` receive it), `mhp_refresh` (`Path=/api/auth`), and `mhp_guest` (`Path=/api`): httpOnly, SameSite=Lax, Secure (`COOKIE_SECURE`, default true in prod). Admin writes and Socket.IO handshakes require `Origin` = `APP_URL`. Live sockets are dropped at the access token `exp` and re-check the active user on join and ready.
- Articles are stored as Markdown. The server renders it (raw HTML off) and sanitizes the HTML with an allowlist before sending it.
- No uploads in v1 (no article covers). If added: type sniffed, size capped (2 MB), re-encoded, random file names, served without execution.

## Secrets and data

- Secrets only in env. `.env` files are never committed or read by agents.
- Logs redact cookies, `authorization`, `referer`, `x-revalidate-secret`, tokens, passwords, codes.
- Postgres and Redis listen on localhost only. Backups encrypted off the server ([deployment.md](deployment.md)).

## Known legacy issues fixed by the rebuild

- PRO codes and admin logic in the browser.
- Scores, XP and coins written by the client.
