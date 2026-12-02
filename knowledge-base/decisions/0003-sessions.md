# 0003 · Sessions

**Context.** Tokens in browser storage can be stolen by any injected script.

**Decision.**
- httpOnly, Secure, SameSite=Lax cookies. The front never sees a token.
- Short access JWT (15 min, HS256, jose) + rotating refresh token (30 days, stored hashed, family revoked on reuse).
- Per-request user check: a blocked or deleted user loses access on the next request.
- Front and API share one origin (`/api` proxied by nginx), so no CORS for the app itself.

**Consequences.** The API client refreshes once on 401 and retries. Server components that need the user call the API with the incoming cookies.
