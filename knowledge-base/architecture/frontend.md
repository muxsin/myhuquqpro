# Front architecture

Next.js App Router + Feature-Sliced Design ([ADR 0002](../decisions/0002-repo-structure.md)).

## Layout

```
front/
  app/[locale]/...        Next routes only: thin files that render a views slice, plus metadata
  src/
    app/                  providers, global styles (tokens), fonts, root layout pieces
    views/                one screen per slice (FSD "pages")
    widgets/              self-contained page blocks (header, footer, question card, leaderboard)
    features/             one user action each (answer-question, redeem-pro-code, create-duel)
    entities/             business entities: model, api, small UI (user, topic, question, article)
    shared/               ui kit, api client, lib, hooks, i18n, config
  public/                 icons, manifest, robots fallback
```

- Imports only go down the layers; no imports between slices of one layer. Slices are used through their `index.ts`.
- Segments: `ui/`, `model/`, `api/`, `lib/`. One component per file. Components render; logic lives in `model/` hooks.
- ESLint `boundaries` enforces the rules.

## Rendering

| Area                                        | Mode                                   |
| ------------------------------------------- | -------------------------------------- |
| Home, topics, articles, cheatsheets, Legal English terms, SEO pages, dev page | Static / ISR, server components |
| Quiz, exam, course, duel, results, profile, shop, admin | Client components, TanStack Query |

- Server components fetch the API with `API_INTERNAL_URL` and `next: { revalidate, tags }`. Admin writes call the front's revalidate route with a secret.
- Client components use `shared/api/http-client.ts`: JSON, `credentials: 'include'`, one refresh on 401, typed `ApiError`.
- `middleware.ts` sets the page CSP with a per-request nonce (sources in [security.md](security.md)). Env vars: [deployment.md](deployment.md).

## Session

- `entities/session` holds the current user (id, name, role, pro_until, coins, xp) from `GET /api/auth/me`. Never tokens.
- Guards: `RequireAuth`, `RequireAdmin`, `GuestOnly`. Pages that need a user render a skeleton until the session loads.

## i18n

- next-intl, locales `uz` (default, no prefix), `ru`, `en` ([ADR 0012](../decisions/0012-i18n-urls.md)).
- Messages in `src/shared/i18n/messages/`. `ru` and `en` typed against `uz`.

## UI

- shadcn/ui kit in `src/shared/ui/`, tokens in `src/app/styles/globals.css`. See `design-system/`.
- Fonts via `next/font` (Geologica, self-hosted at build). Icons: lucide-react.
- Images via `next/image` with explicit sizes.

## State

- Server state: TanStack Query. URL state: search params (filters, tabs, page). Local UI state: React. Small global UI state (exam in progress): Zustand.
- An exam or duel in progress survives refresh: the server holds the attempt, the client resumes it.
