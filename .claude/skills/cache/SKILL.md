---
name: cache
description: Adds caching to a MyHuquqPro read path — Redis keys with TTL and invalidation on write, or Next ISR tags with on-demand revalidation. Use for hot reads (topic lists, question ids per topic, article lists, leaderboards) — never for coins, PRO or attempts in progress.
argument-hint: <endpoint or page to cache>
---

# Caching

Rules: `knowledge-base/architecture/performance.md`, ADR 0006. Cache only data that may be a few seconds stale. **Never** cache coins, XP, PRO status, or anything an attempt or payment decision reads.

**Redis (API):**

1. Key `mhp:<domain>:<view>:<stable params>`, built by one helper per domain.
2. TTL always (`EX`): 30 s for leaderboards and live lists, 5–10 min for reference content.
3. Read: get → hit parsed with the response schema → miss loads from Postgres and sets.
4. Invalidate in the service method after the write commits.
5. Redis down → fall back to Postgres with a warning log; caching never breaks a request.

**Next (pages):**

1. Public server fetches carry `next: { revalidate, tags }`; tags come from `core/revalidate/tags.ts`.
2. Admin writes call the revalidate route with the secret for the affected tags.

**Tests:** hit, miss, invalidation or revalidation after a write, Redis failure falls back.
