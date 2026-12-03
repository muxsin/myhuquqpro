---
name: auth-guard
description: Protects MyHuquqPro routes — requireAuth, requireAdmin, ownership and PRO checks on the backend, RequireAuth/RequireAdmin/GuestOnly guards on the front. Use when adding a protected route, a PRO-gated feature, or building the auth module itself.
argument-hint: <route or feature to protect>
---

# Auth and access

Model (`knowledge-base/architecture/security.md`): roles `user` and `admin`; the owner is an admin with `is_owner`. PRO is `pro_until > now()` or admin (pending Q22). Guests can use demo and practice where the spec allows.

**Backend** (`backend/src/core/auth/`):

- `requireAuth` reads the httpOnly access cookie, loads the user, rejects blocked or deleted users → 401.
- `requireAdmin` → 403 for non-admins. Owner-only actions check `is_owner`.
- Ownership: services load by `(id, user_id)`; another user's id is a 404, never a leak.
- PRO-gated routes check PRO on the server at request time.
- Sessions: short access token + rotating refresh token with reuse detection, httpOnly, `secure`, `sameSite=lax`; logout revokes the family. Passwords with argon2. Login, register, reset and code redemption are rate-limited.
- Building `core/auth` itself → `core-developer` + `security-reviewer`.

**Front:**

- The session comes from `GET /api/auth/me` into `entities/session`; never tokens in JS.
- Wrap views in `RequireAuth`, `RequireAdmin` or `GuestOnly`. PRO-locked content shows the locked state with the upgrade path.
- The UI only hides; the API is the guard.

**Tests:** per route 401 without a session, 403 for the wrong role, 404 for another user's record, success with the right access; PRO route without PRO is refused.
