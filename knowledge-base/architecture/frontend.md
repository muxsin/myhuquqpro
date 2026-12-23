# Front architecture

Next.js App Router + Feature-Sliced Design ([ADR 0002](../decisions/0002-repo-structure.md)).

## Layout

```
front/
  proxy.ts                Next 16 proxy: next-intl locale routing + per-request nonce CSP
  app/[locale]/...        Thin routes rendering views slices, metadata, `[...rest]` notFound()
  app/api/revalidate/     Data Cache tag revalidation route (x-revalidate-secret)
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
| Home, topics, articles, cheatsheets, Legal English terms, SEO pages, dev page | Dynamic SSR + Data Cache (`revalidateTag`), server components |
| Quiz, exam, course, duel, results, profile, shop, admin | Client components, TanStack Query |

- `app/[locale]/layout.tsx` calls `await connection()` ([ADR 0016](../decisions/0016-dynamic-ssr-nonce-csp.md)) and reads `x-nonce` from `headers()` for `<Ga4Analytics nonce={nonce} />`. `app/[locale]/[...rest]/page.tsx` calls `notFound()` for unmatched paths inside `[locale]`.
- Server components fetch the API with `shared/api/server-fetch.ts` (`API_INTERNAL_URL`, `next: { revalidate, tags }`, Zod validation). Admin writes call `app/api/revalidate/route.ts` with `x-revalidate-secret` (`revalidateTag`).
- Client components use `shared/api/http-client.ts`: JSON, `credentials: 'include'`, `Accept-Language`, one refresh on 401, typed `ApiError`.
- `next.config.ts` rewrites `/api/:path*` (excluding `/api/revalidate`) to `API_INTERNAL_URL` (`beforeFiles`) so same-origin browser cookies work without nginx, and adds baseline security headers (`poweredByHeader: false`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, `X-Frame-Options`).
- `proxy.ts` runs `next-intl` routing and sets the page CSP with a per-request nonce via `shared/config/csp.ts` (sources in [security.md](security.md)). Env vars: [deployment.md](deployment.md).

## Session

- `entities/session` holds `SessionUser` (`id`, `email`, `name`, `role`, `isOwner`, `locale`, `proUntil`, `coins`, `xp`, `rank`, `attemptsCount`, `bestPercent`, `bestGrade`, `level`) from `GET /api/auth/me` via TanStack Query (`useSession`). Never tokens.
- `level` ([ADR 0019](../decisions/0019-certificate-level.md)) goes stale after an attempt: finishing one, or the quiz opening a finished or expired one, invalidates `sessionKeys.me()`.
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
