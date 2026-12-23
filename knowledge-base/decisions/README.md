# Decisions (ADR)

One file per durable decision: Context, Decision, Consequences. Closed decisions change only by a new ADR that supersedes them.

| #                                      | Decision                                                         |
| -------------------------------------- | ---------------------------------------------------------------- |
| [0001](0001-stack.md)                  | Next.js + Express + PostgreSQL + Redis, TypeScript strict        |
| [0002](0002-repo-structure.md)         | Separate front/backend projects; FSD with `views`; domain modules |
| [0003](0003-sessions.md)               | httpOnly cookie sessions, access JWT + rotating refresh          |
| [0004](0004-postgres-drizzle.md)       | PostgreSQL with Drizzle, UUID v7, migrations in git              |
| [0005](0005-design-language.md)        | Light only, cobalt + flag green, Geologica, banned colors        |
| [0006](0006-rendering-and-caching.md)  | Public caching, client app areas, Redis (HTML superseded by [0016](0016-dynamic-ssr-nonce-csp.md)) |
| [0007](0007-content-as-seed-data.md)   | Built-in legacy content becomes seed data (accepted)             |
| [0008](0008-server-side-scoring.md)    | Answers, scores, XP and coins computed only on the server        |
| [0009](0009-pro-codes.md)              | Admin-made hashed PRO codes with duration and max uses           |
| [0010](0010-duel-modes.md)             | Duel modes `link` (async) and `live` (Socket.IO)                 |
| [0011](0011-auth-providers.md)         | Google ID token + email/password, reset by email, two roles      |
| [0012](0012-i18n-urls.md)              | uz without prefix, `/ru`, `/en`; typed messages                  |
| [0013](0013-vps-deployment.md)         | One Ubuntu VPS, host services, nginx, systemd, nightly backups   |
| [0014](0014-git-flow.md)               | Commit to `main` for now, small conventional commits             |
| [0015](0015-start-from-zero.md)        | No Firebase, no data migration                                   |
| [0016](0016-dynamic-ssr-nonce-csp.md)  | Dynamic SSR HTML with per-request nonce CSP + Data Cache (`revalidateTag`) |
| [0017](0017-admin-panel.md)            | Admin panel rules: owner/self block 403, import 422, limits, ticker i18n |
| [0018](0018-db-roles.md)               | DB roles: `myhuquqpro_owner` migrates (peer auth), app role DML only |
| [0019](0019-certificate-level.md)      | Certificate level from demo and exam only; demo draws evenly by topic |
