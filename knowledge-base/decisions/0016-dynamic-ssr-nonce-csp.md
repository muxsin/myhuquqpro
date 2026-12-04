# 0016 · Dynamic SSR with per-request nonce CSP

Supersedes the built-HTML clause of [ADR 0006](0006-rendering-and-caching.md).

**Context.** [Security](../architecture/security.md) enforces a per-request nonce `Content-Security-Policy` in `front/proxy.ts` without `'unsafe-inline'` in `script-src`. Pre-built static/ISR HTML pages cannot embed a fresh per-request nonce in Next.js inline bootstrap scripts, and a stale cached HTML nonce fails CSP.

**Decision.**
- All `app/[locale]/` HTML pages use **Dynamic SSR** via `await connection()` in `front/app/[locale]/layout.tsx`, which reads `x-nonce` from `headers()` and passes it to `<Ga4Analytics nonce={nonce} />`.
- Unmatched localized paths hit `front/app/[locale]/[...rest]/page.tsx`, which calls `notFound()` inside the `[locale]` segment.
- Public server component reads use `serverFetch` (`shared/api/server-fetch.ts`) with the Next Data Cache (`next: { revalidate, tags }`), invalidated on admin writes via `POST /api/revalidate` (`revalidateTag`).
- Redis hot-read caching ([ADR 0006](0006-rendering-and-caching.md)) and nginx 1-year caching of `/_next/static/` remain unchanged; nginx never caches HTML.

**Consequences.** Every HTML response carries a fresh nonce matching its CSP header, while API data stays cached in the Next Data Cache and Redis.
