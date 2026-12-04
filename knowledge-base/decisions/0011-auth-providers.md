# 0011 · Auth providers

**Context.** The legacy site offers Google and email/password. Firebase did the work; now the API does.

**Decision.**
- Google: Google Identity Services button on the front returns an ID token; the API verifies it (audience = our client id) and finds or creates the user by Google subject id.
- Email/password: argon2id hashes, rate-limited login, generic error messages.
- Password reset by email link (single use, 30 min, stored hashed). SMTP and Google OAuth settings come from env.
- Roles: `user`, `admin`. The owner account is seeded from env and cannot be demoted.

**Consequences.** Linking a Google login to an existing email account requires `email_verified` from Google, clears `passwordHash`, invalidates unused password resets, and revokes existing refresh sessions.
