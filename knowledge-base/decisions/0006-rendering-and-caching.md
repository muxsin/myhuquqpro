# 0006 · Rendering and caching

Partially superseded by [ADR 0016](0016-dynamic-ssr-nonce-csp.md) (built-HTML clause replaced by Dynamic SSR + Data Cache).

**Context.** The site must stay fast at peak (~1000 users) on one VPS. Most traffic is public content and tests.

**Decision.**
- Public pages (home, topic lists, articles, SEO pages, cheatsheets, Legal English terms) are static or ISR: built HTML, revalidated on admin change through an on-demand revalidate call.
- User areas (tests in progress, results, profile, duel, admin) render on the client with TanStack Query.
- Redis caches hot reads (topic lists, question sets per topic, leaderboards) with short TTL and invalidation on write. Never coins, PRO status or scores in progress.
- nginx serves `/_next/static` and images with long cache headers and gzip/brotli.
- Load target: p95 API < 200 ms at 100 concurrent users, verified by k6 before launch.

**Consequences.** Admin writes trigger revalidation. Cloudflare in front is a future idea, not needed now.
