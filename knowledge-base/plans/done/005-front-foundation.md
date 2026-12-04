---
id: 005
title: Build the front foundation and site shell
status: done
depends: [001]
created: 2026-12-02
updated: 2026-12-04
---

# 005 · Front foundation

## 1. Goal

`front/` is a Next.js app with FSD layers, our tokens and type scale, Geologica, the ported UI kit, three languages, the API client and the public site shell.

## 2. Spec and decisions

ADR 0002, 0005, 0006, 0012; architecture/frontend.md; design-system/*; standards/ui-copy.md.

## 3. Approach

App Router with `app/[locale]/` thin routes rendering `src/views` slices. Tailwind v4 tokens in `src/app/styles/globals.css`. Port the reference UI kit one component per file, restyled with our tokens, with its tests. next-intl middleware: `uz` without prefix, `/ru`, `/en`.

## 4. Steps

- [x] Scaffold: Next.js (TS strict, App Router, `output: 'standalone'`), ESLint with `boundaries` for FSD, Prettier, Vitest + Testing Library, Playwright.
- [x] Tokens and type scale in `globals.css` per design-system/tokens.md; `cn()` aware of type classes.
- [x] Fonts: Geologica via `next/font/google` (latin, latin-ext, cyrillic), `display: swap`.
- [x] i18n: next-intl config, middleware, `src/shared/i18n/messages/{uz,ru,en}.json`, typed `ru`/`en` against `uz`, `<html lang>` per locale.
- [x] UI kit port (Actions, Fields, Switching, Data, Feedback groups from components.md) with their tests.
- [x] `shared/api/http-client.ts` (credentials include, Accept-Language, one refresh on 401, `ApiError`), Zod response parsing, TanStack Query provider.
- [x] `shared/config`: routes, contacts (Telegram, phone, email, card), external URLs, constants.
- [x] Shell widgets: `site-header` (Logo, nav per patterns.md, LanguageSwitch, sign-in button placeholder until 006), `site-footer`, `mobile-tab-bar`; layouts; `not-found` and `error` pages.
- [x] Brand: `Logo` component; optimized logo and icons in `public/` (same legacy paths).
- [x] GA4 loader from `NEXT_PUBLIC_GA_ID` with page views on route change.
- [x] Revalidate route `app/api/revalidate/route.ts` (secret header, tags).
- [x] E2E: shell renders in uz/ru/en at 1440/768/390 with no console errors.

## 5. Files

| File | Project / layer | Change |
| ---- | --------------- | ------ |
| `front/package.json`, `next.config.ts`, `tsconfig.json`, `eslint.config.js`, `vitest.config.ts`, `playwright.config.ts` | front | new |
| `front/app/[locale]/layout.tsx`, `page.tsx` (placeholder home), `not-found.tsx`, `error.tsx` | routes | new |
| `front/src/app/{providers,styles}/*` | app | new |
| `front/src/shared/{ui,api,config,i18n,lib}/*` | shared | new |
| `front/src/widgets/{site-header,site-footer,mobile-tab-bar}/*` | widgets | new |
| `front/src/features/language-switch/*` | features | new |

## 6. Acceptance criteria

- [x] `/`, `/ru`, `/en` render the shell with correct `lang` and switch languages without losing the path.
- [x] A missing `ru` or `en` message key fails typecheck.
- [x] An upward FSD import fails lint.
- [ ] Lighthouse on the shell page: performance ≥ 95, accessibility ≥ 95.
- [x] No raw hex colors outside `globals.css` (lint rule or grep check in verify).

## 7. Risks and notes

- Header nav items link to routes built by later plans; until then they point to the localized `not-found` view via `app/[locale]/[...rest]/page.tsx`.
- Commits: `b0f3df8..4f76805` (ADR 0016 Dynamic SSR + Data Cache + per-request nonce CSP).
