---
name: new-view
description: Adds a screen to the MyHuquqPro front — Next.js route file under app/[locale], an FSD views slice, metadata, guards, i18n in uz/ru/en, loading/empty/error/locked states, tests. Use when a new page or screen is needed.
argument-hint: <screen name, URL and what it shows>
---

# New view

1. **Route:** `front/app/[locale]/<path>/page.tsx` — a thin file: `generateMetadata` (localized title, description, canonical, alternates) and render of the views slice. Add the path to the routes constant in `src/shared/config/`.
2. **Rendering:** public content → server component, static or ISR with `revalidate` and tags (ADR 0006). User areas → a client view inside a guard (`RequireAuth`, `RequireAdmin`, `GuestOnly`) that shows a skeleton until the session loads.
3. **Slice:** `front/src/views/<name>/ui/<name>-view.tsx` + `index.ts`. The view composes widgets and features; no fetching logic inline (server fetch helpers live in the entity `api/`).
4. **Layout:** follow `knowledge-base/design-system/patterns.md` (public shell or admin shell). Do not repeat the page title in the header.
5. **Text:** every string through next-intl, keys added to uz, ru and en messages. Copy per `standards/ui-copy.md`.
6. **States:** loading (skeleton with final size), empty, error with retry, locked (PRO) where it applies.
7. **Tests:** Testing Library for states and guards; add the route to an E2E spec and `front/e2e/spec-map.txt`.
8. **Docs:** add the route and slice to the codebase map; new public URL → `architecture/seo.md` and the sitemap source.

Load the `design-system` skill before building visible parts.
