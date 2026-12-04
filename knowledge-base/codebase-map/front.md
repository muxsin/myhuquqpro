# Front map (`front/`)

Layers and rules: [architecture/frontend.md](../architecture/frontend.md). Paths relative to `front/`.

## Project

| Path | Purpose |
| --- | --- |
| `package.json` | Next 16.5, React 19, next-intl, TanStack Query, Zod, Tailwind v4, shadcn/Radix; scripts `dev`, `build`, `start`, `typecheck`, `lint`, `lint:files`, `test`, `test:watch`, `test:coverage`, `test:e2e` |
| `next.config.ts` | `output: 'standalone'`, `next-intl` plugin (`src/shared/i18n/request.ts`), Turbopack root |
| `proxy.ts` | Next 16 proxy (`proxy.test.ts`): `next-intl` routing and per-request nonce + `Content-Security-Policy` |
| `tsconfig.json` | Strict TS (`noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`), `@/*` -> `./src/*` |
| `eslint.config.js` | Next core-web-vitals + TS, `boundaries` FSD layer/index rules, raw-hex ban outside `globals.css` |
| `postcss.config.mjs` | `@tailwindcss/postcss` |
| `vitest.config.ts` | jsdom, `test-setup.ts`, coverage 80% lines / 75% branches (`src/`, `app/`, `proxy.ts`) |
| `playwright.config.ts` | E2E in `e2e/` on `localhost:3000` (`desktop` 1440, `tablet` 768, `mobile` 390) |
| `.env.example` | `NEXT_PUBLIC_API_URL`, `API_INTERNAL_URL`, `NEXT_PUBLIC_GA_ID`, `NEXT_PUBLIC_GOOGLE_CLIENT_ID`, `REVALIDATE_SECRET` |

## Routes (`app/`)

| Path | Purpose |
| --- | --- |
| `app/[locale]/layout.tsx` | `await connection()`, `x-nonce` header to `Ga4Analytics`, locale check, `setRequestLocale`, Geologica, providers, shell |
| `app/[locale]/page.tsx` | Locale home route rendering `HomeView` |
| `app/[locale]/[...rest]/page.tsx` | Catch-all inside `[locale]` calling `notFound()` for localized 404 |
| `app/[locale]/not-found.tsx` | Locale 404 screen with `EmptyState` and home link |
| `app/[locale]/error.tsx` | Client error boundary with `ErrorState` and reset |
| `app/api/revalidate/route.ts` | `POST /api/revalidate`: timing-safe `x-revalidate-secret`, Zod `{ tags }`, `revalidateTag` |

## App (`src/app/`)

| Path | Purpose |
| --- | --- |
| `src/app/styles/globals.css` | Tokens (`:root` + `@theme inline`), type scale (`text-h1`..`text-reading`), container widths |
| `src/app/fonts/geologica.ts` | `Geologica` via `next/font/google` (`latin`, `latin-ext`, `cyrillic`, 400/500/600, `swap`) |
| `src/app/providers/` | `QueryProvider` (`QueryClient` defaults + `Toaster`) |
| `src/app/analytics/` | `Ga4Analytics` (`NEXT_PUBLIC_GA_ID`, nonce-aware script, route-change page views) |

## Views (`src/views/`)

| Path | Purpose |
| --- | --- |
| `src/views/home/` | `HomeView` placeholder home card linking to tests and course |

## Widgets (`src/widgets/`)

| Path | Purpose |
| --- | --- |
| `src/widgets/site-header/` | `SiteHeader`: `Logo`, 5 primary + 4 more-dropdown links, `LanguageSwitch`, sign-in placeholder, mobile `Sheet` |
| `src/widgets/site-footer/` | `SiteFooter`: brand, section links, support contacts, `/dev` link |
| `src/widgets/mobile-tab-bar/` | `MobileTabBar`: 4 bottom tabs `< md` (home, tests, articles, profile) |

## Features (`src/features/`)

| Path | Purpose |
| --- | --- |
| `src/features/language-switch/` | `LanguageSwitch`: `UZ`/`RU`/`EN` `SegmentedControl` preserving path and query (`Suspense`) |

## Shared (`src/shared/`)

| Path | Purpose |
| --- | --- |
| `src/shared/api/` | `http-client.ts` (`apiFetch`, `ApiError`, credentials include, `Accept-Language`, single refresh on 401, Zod); `server-fetch.ts` (`serverFetch` with `API_INTERNAL_URL`, `revalidate`/`tags`, Zod) |
| `src/shared/config/` | `constants.ts`, `contacts.ts`, `routes.ts`, `csp.ts` (`buildCspHeader`, `generateNonce`), `test-setup.ts` |
| `src/shared/i18n/` | `routing.ts` (`uz` `as-needed`, `ru`, `en`, `localeDetection: false`), `navigation.ts`, `request.ts`, `messages.ts` (key parity vs `uz`), `messages/{uz,ru,en}.json` |
| `src/shared/lib/` | `cn.ts` (`clsx` + `tailwind-merge` aware of `text-h1`..`text-reading`) |
| `src/shared/ui/` | Actions (`button`), Fields (`input`, `text-field`, `password-field`, `text-area-field`, `select`, `select-field`, `checkbox`, `search-input`), Switching (`tabs`, `segmented-control`, `dropdown-menu`, `popover`, `tooltip`, `sheet`), Data (`card`, `badge`, `progress`, `data-table`, `data-table-pagination`, `truncated-text`, `detail-list`, `avatar`, `separator`), Feedback (`toaster`, `dialog`, `alert-dialog`, `confirm-dialog`, `form-error`, `empty-state`, `error-state`, `skeleton`), Brand (`logo`) |

## Public and E2E

| Path | Purpose |
| --- | --- |
| `public/` | `logo.png`, `favicon.ico`, `favicon-48x48.png`, `favicon-192x192.png`, `apple-touch-icon.png` |
| `e2e/` | `shell.spec.ts` (shell render, locale switch, nav, mobile drawer at 1440/768/390); `spec-map.txt` (path-to-spec map for `scripts/gate.sh`) |
