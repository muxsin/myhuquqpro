# Testing standards

Tests are how agents check their own work. Every change ships with tests that cover it.

## Tools

| Project   | Tools |
| --------- | ----- |
| backend | Vitest, Supertest, real Postgres (`TEST_DATABASE_URL`, testcontainers, or local Postgres) per worker, Redis mock |
| front     | Vitest, Testing Library (jsdom) |
| E2E       | Playwright in Chrome, 1440 / 768 / 390 |
| load      | k6 (`backend/load/`) |

Coverage: backend 90% lines, 85% branches; front 80% lines, 75% branches.

## Backend

Every route: success, 422, 401, 403, 404, 409 where relevant. Abuse: other users' ids, unknown fields, oversized input, double submit, replayed answer, late exam answer, code brute force.
Scoring: exact XP/coin awards, idempotency per attempt, transaction rollback, concurrent submits.

## Front

Test behaviour through roles and labels: loading, empty, error, locked (PRO), signed out. Text checks in uz; one ru and en smoke test per screen. Mock at the api-function boundary.

## E2E

Main flow of each feature in Chrome. Fails on any console error. Mocks copy the real response shape.

## Never

Weaken an assertion to go green, change production code only to satisfy a test, snapshot-only tests, `skip`/`only` left in code.
