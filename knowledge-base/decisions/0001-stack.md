# 0001 · Stack

**Context.** The legacy site is one 1.3 MB `index.html` with Firebase. It cannot be secured, tested or grown. Traffic is small (20–50 concurrent, ~1000 peak).

**Decision.**
- Front: Next.js (App Router), React, TypeScript strict, Tailwind v4, shadcn/ui, TanStack Query, react-hook-form + Zod, next-intl.
- Backend: Node.js LTS, Express 5, TypeScript strict, Zod, Drizzle ORM, PostgreSQL, Redis (ioredis), Socket.IO, pino, argon2, jose.
- Tests: Vitest, Supertest, Testing Library, Playwright.
- Versions: latest stable at setup time, pinned exactly.

**Consequences.** Same backend toolset as the owner's other projects, so agents, skills and hooks carry over. Two processes to run (Next, API) plus Postgres and Redis.
