---
name: review-patterns
description: Recurring security findings in MyHuquqPro backend reviews; check these first on every backend diff
metadata:
  type: project
---

Recurring patterns seen in backend reviews (first seen 2026-12-03, plan 002 foundation):

- Prod-unsafe env defaults: TRUST_PROXY defaults to 0 even in production. Behind nginx this collapses every client into one rate-limit bucket (site-wide 429 DoS). Check that prod-critical vars are required when NODE_ENV=production.
- Rate limiter is mounted before pino-http, so 429s are never logged. Check abuse visibility whenever middleware order changes.
- Pino redact paths use `*.x` (one level deep only). pino-http does not log bodies or redact req.url query strings. Flag any route that puts tokens/codes in URLs or logs bodies.
- Health exemption decision: keep /api/health/* under the global per-IP limit; if ever exempted, only by loopback socket address, never req.ip.

**Why:** these are latent until auth/PRO-code/exam modules land, then become real (brute force invisible, tokens in logs).
**How to apply:** re-check each item on every backend diff; escalate once auth routes exist.
