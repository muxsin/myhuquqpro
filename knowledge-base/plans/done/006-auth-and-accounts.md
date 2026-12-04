---
id: 006
title: Add sign-in, sessions and accounts
status: done
depends: [003, 005]
created: 2026-12-02
updated: 2026-12-04
---

# 006 · Auth and accounts

## 1. Goal

People can register and sign in with email/password or Google, stay signed in safely, reset a forgotten password, see a basic profile and sign out. Admin role and the owner account exist.

## 2. Spec and decisions

Spec 02 (screens, display name rule), ADR 0003, 0011, Q14; architecture/security.md (auth), api.md (auth and account).

## 3. Approach

`core/auth` holds tokens, cookies, password hashing, Google verification and guards; `modules/auth` holds routes. Access JWT 15 min + rotating refresh 30 days with family revoke on reuse. Front holds only the user object. Google Identity Services button on the front sends the ID token to `/api/auth/google`.

## 4. Steps

- [x] `core/auth/password.ts` (argon2id), `tokens.ts` (jose HS256), `cookies.ts`, `refresh.ts` (rotation, reuse detection), `google.ts` (verify audience, issuer, expiry, `email_verified`).
- [x] `core/auth/guards.ts`: `requireAuth`, `requireAdmin`, per-request user check (blocked/deleted → 401).
- [x] `modules/auth`: register, login, google, refresh, logout, forgot, reset; login and reset rate limits per security.md.
- [x] `core/mail`: SMTP sender (nodemailer) and the reset email in uz/ru/en; plain, no images.
- [x] `modules/users`: `GET /auth/me`, `PATCH /me` (name 2–60 chars, locale).
- [x] Seed: owner account from `OWNER_EMAIL`/`OWNER_PASSWORD` (role admin, `is_owner`), plus admin role for `jnbek93@gmail.com` when that account exists (Q14).
- [x] Audit rows for login, failed login, logout, password change, role change.
- [x] Backend tests: every route success, 401/422, wrong password, reuse of a refresh token revokes the family, Google token with wrong audience, unverified email, reset token single use and 30 min expiry, rate limits.
- [x] Front: `entities/session` (store, `useSession`, guards), `features/auth-by-email`, `features/register`, `features/auth-by-google`, `features/password-reset`, `features/logout` (clears query cache and stores).
- [x] Views: `/kirish`, `/royxatdan-otish`, `/parol-tiklash` (request and set), `/profil` (name, email, role badge, sign out; stats tiles filled by 007, PRO by 010).
- [x] Header shows the user's first name and a menu (Profile, Results, Language, Sign out).
- [x] E2E: register, sign out, sign in, reset flow with a mocked mail transport.

## 5. Files

| File | Project / layer | Change |
| ---- | --------------- | ------ |
| `backend/src/core/auth/*`, `backend/src/core/mail/*` | core | new |
| `backend/src/modules/{auth,users}/*` | modules | new |
| `backend/seed/seed-dev.ts`, `seed-owner.ts` | seed | new |
| `front/src/entities/session/*` | entities | new |
| `front/src/features/{auth-by-email,register,auth-by-google,password-reset,logout}/*` | features | new |
| `front/src/views/{login,register,password-reset,profile}/*`, `front/app/[locale]/(auth)/*` | views, routes | new |

## 6. Acceptance criteria

- [x] Tokens never appear in responses, JS-readable cookies or logs.
- [x] 10 failed logins in 15 min for one IP + email → 429 for that pair.
- [x] Forgot password answers the same for known and unknown emails.
- [x] A blocked user is signed out on the next request.
- [x] The owner cannot be demoted or blocked through the API.
- [x] Registration name is rendered as text everywhere (XSS test with `<img onerror>`).
- [x] Error messages are translated, never raw library text.

## 7. Risks and notes

- Google sign-in and SMTP need `GOOGLE_CLIENT_ID` and SMTP vars in `.env` (owner provides).
- Linking: a Google login with an email that already has a password account links only when Google says the email is verified, atomically clearing `password_hash`, invalidating unused resets, and revoking existing refresh tokens.
- Commits: `bf14bdb..9b19c3f`.
