# Security model

Security wins over speed and convenience.

## Every route

- Zod validation of params, query and body; unknown fields stripped.
- `requireAuth` / `requireAdmin` where needed. Ownership checks: a user reads and writes only their own attempts, results and profile.
- Tests: success, 401, 403, 404, 422, and abuse (other users' ids, oversized input, double submit).

## Auth

- argon2id passwords, min 8 chars. Generic "wrong email or password".
- Login rate limit: 10 failures per 15 min per IP + email. Password reset: 3 per hour per email, same response whether the email exists or not.
- Sessions per [ADR 0003](../decisions/0003-sessions.md). Logout revokes the refresh family.
- Google ID token verified for audience, issuer, expiry, `email_verified`.

## Cheating and abuse

- Correct answers never reach the client before the answer is submitted ([ADR 0008](../decisions/0008-server-side-scoring.md)).
- Exam time enforced by the server. Answer endpoints rate-limited per user.
- Coin and XP awards are idempotent per attempt (unique constraint), so a replayed request awards nothing.
- PRO codes hashed, redemption rate-limited ([ADR 0009](../decisions/0009-pro-codes.md)).

## Web

- helmet with a strict CSP: self, Google Identity, Google Analytics, YouTube embeds, `www.muxsinjon.uz` (dev page frame). No inline scripts except Next's nonce.
- Cookies httpOnly, Secure, SameSite=Lax. Admin writes require `Origin` = `APP_URL`.
- Admin-written rich text (articles) is sanitized on the server (allowlist) before storage.
- Uploads (article images): type sniffed, size capped (2 MB), re-encoded, random file names, served from a static folder without execution.

## Secrets and data

- Secrets only in env. `.env` files are never committed or read by agents.
- Logs redact cookies, tokens, passwords, codes.
- Postgres and Redis listen on localhost only. Backups encrypted at rest off the server.

## Known legacy issues fixed by the rebuild

- PRO codes and admin logic in the browser.
- Scores, XP and coins written by the client.
