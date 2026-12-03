# MyHuquqPro API

Express 5, TypeScript strict, Postgres, Redis. Node 22.12 or newer.

## Run locally

```sh
cp .env.example .env
docker compose up -d
npm install
npm run dev
```

`GET http://127.0.0.1:4000/api/health/live` answers `{ "status": "ok" }`. Redis is optional: stop it and the API keeps serving, with rate limits in memory and `redis: false` on `/api/health/ready`.

## Commands

| Command | What |
| ------- | ---- |
| `npm run dev` | Watch mode with `.env` |
| `npm run build` | Compile to `dist/` |
| `npm start` | Run `dist/server.js` |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run lint` | ESLint, zero warnings |
| `npm test` | Vitest once |
| `npm run test:coverage` | Vitest with coverage thresholds |
| `docker compose up -d` | Dev Postgres and Redis on localhost |
| `docker compose down` | Stop them (add `-v` to drop the data) |

Architecture: `knowledge-base/architecture/backend.md`. File map: `knowledge-base/codebase-map/backend.md`.
