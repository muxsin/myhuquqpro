# Roadmap

Order follows dependencies. Each row is one plan in `idea/`, built through the [feature loop](../workflow/feature-loop.md) after the owner approves the plans.

| #   | Plan | Contents | Depends on |
| --- | ---- | -------- | ---------- |
| 001 | Repo and harness | `legacy/`, root tooling, `.claude/` agents, hooks, skills, gate scripts, CI | — |
| 002 | Backend foundation | Express app, env, logger, errors, health, Redis, rate limits, tests | 001 |
| 003 | Database foundation | Drizzle, migrations, all tables, dev Postgres | 002 |
| 004 | Content extraction and seed | Legacy content → JSON seed → Postgres | 003 |
| 005 | Front foundation | Next.js, FSD, tokens, Geologica, UI kit, i18n, API client, site shell | 001 |
| 006 | Auth and accounts | Email/password, Google, sessions, reset, profile, roles, owner seed | 003, 005 |
| 007 | Practice tests | Attempt engine, practice/demo, notebook, results, rewards, ranks, leaderboard | 004, 006 |
| 008 | National exam | PRO-gated 45-question exam, server timer, grades | 007, 010 |
| 009 | Course and certificates | Lectures, stages, progress, certificates, verify page | 007 |
| 010 | PRO and shop | Codes, redeem, coins purchase, PRO checks, shop page | 006 |
| 011 | Articles | List, reader, categories, Markdown, SEO meta | 004, 005, 006 |
| 012 | Media and reference | Video, audio, cheatsheet, 40 laws, Legal English, consulting | 004, 005, 007 |
| 013 | Duel: link mode | Create, share, play, results, expiry | 007 |
| 014 | Duel: live mode (done) | Socket.IO rooms, rounds, reconnect, results | 013 |
| 015 | Admin panel (done) | Shell, users, PRO codes, content CRUD, audit log | 007–014 |
| 016 | Home and site chrome (done) | Home sections, search, ticker, FAQ, DTM calculator, footer | 007, 011, 012 |
| 017 | SEO and legacy URLs (done) | Landing pages, sitemap, robots, metadata, hash links | 011, 016 |
| 018 | Dev page | `/dev` frame, owner credit | 005 |
| 019 | Performance and load (done) | Caching, budgets, Lighthouse, k6 (staging load test handed off to 020-server) | 007–018 |
| 020 | Deployment | Releases, systemd, nginx, backups, monitoring (+ server plan) | 019 |
| 021 | Launch | Cutover from the legacy host, checks, announcement (+ server plan) | 020 |
| 022 | Live duel file split | Split oversized live gateway, duels service, socket auth, use-live-duel | 014 |
| 023 | Test db prefix (idea) | Per-process db name prefix so parallel vitest runs stop dropping each other's databases | 002 |
| 024 | Live fixes (done) | Issues found testing the live domain: deploy workflow, headers, layout and UI fixes | 020 |
| 025 | Rate limits for server rendering (done) | Separate SSR bucket in the API, per-IP page limits in nginx | 024 |
| 026 | Certificate level check (done) | Demo as level check, result next steps, shop and articles in nav and home | 007, 010, 011, 016 |
