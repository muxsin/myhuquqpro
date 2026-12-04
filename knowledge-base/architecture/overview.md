# Architecture overview

```
Browser
  │ https://myhuquqpro.uz
  ▼
nginx (TLS, static cache, gzip/brotli)
  ├── /api/*, /socket.io/*  →  API  (backend/, Express 5, :4000)
  │                              ├── PostgreSQL (source of truth)
  │                              └── Redis (cache, rate limits, live duel state)
  └── everything else       →  Web  (front/, Next.js, :3000)
                                 └── calls the API for data (server: internal URL, client: /api)
```

- Front: [frontend.md](frontend.md). Backend: [backend.md](backend.md). Data: [database.md](database.md). Endpoints: [api.md](api.md).
- Security: [security.md](security.md). Speed and caching: [performance.md](performance.md). Live duel: [realtime.md](realtime.md).
- SEO and URLs: [seo.md](seo.md). Production: [deployment.md](deployment.md).

## Rules

- The API is the only source of truth. The front validates responses with Zod.
- Permissions are enforced by the API; the front only hides what the user cannot do.
- Scores, XP, coins and PRO are computed only on the server ([ADR 0008](../decisions/0008-server-side-scoring.md)).
- Public pages use Dynamic SSR + Data Cache ([ADR 0016](../decisions/0016-dynamic-ssr-nonce-csp.md)); user areas are client-rendered ([ADR 0006](../decisions/0006-rendering-and-caching.md)).

## Local development

- Postgres and Redis via `backend/docker-compose.yml` (dev only) or Homebrew.
- `backend`: `npm run dev` on 4000. `front`: `npm run dev` on 3000. Always these ports; reuse a running server.
- Seed: `npm run db:migrate && npm run seed:content && npm run seed:dev` (dev owner account from `backend/.env`).
