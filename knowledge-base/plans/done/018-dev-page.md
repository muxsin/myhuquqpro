---
id: 018
title: Add the /dev owner page
status: done
depends: [005]
created: 2026-12-02
updated: 2026-12-09
---

# 018 · Dev page

## 1. Goal

`/dev` shows `https://www.muxsinjon.uz/dev` in a full-viewport frame under a slim owner info bar, and the footer credit links to it.

## 2. Spec and decisions

- Spec 11 owner answers: new `/dev` page, muxsinjon.uz/dev full screen in a frame, plus owner info. Spec 01: owner and developer Muxsinjon.
- `architecture/seo.md`: `/dev` static. `security.md` L27: CSP allows `www.muxsinjon.uz` as the frame source.
- `design-system/components.md`: `DevFrame` in `views/dev`, fallback link; `SiteFooter` "Developed by Muxsinjon" → `/dev`.
- Header check on 2026-12-02: `curl -sI https://www.muxsinjon.uz/dev` → 200, no `X-Frame-Options`, no CSP `frame-ancestors`. Re-check when building.

## 3. Approach

- Route outside the public shell (no `SiteHeader`, footer, ticker, help button). A 48 px bar: "Muxsinjon · Owner and software engineer" (translated) and two links: `muxsinjon.uz` and "Open in a new tab" (to the frame URL). Below it the iframe at `height: calc(100dvh - 48px)`, width 100%, no border.
- iframe: `title="Muxsinjon"`, `src` from `shared/config/site.ts`, `referrerPolicy="strict-origin-when-cross-origin"`, `sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-forms"`.
- Loading: `Skeleton` over the frame until `onLoad`. A blocked frame cannot be detected reliably across origins, so: if `onLoad` has not fired after 10 s, show a centered card with the fallback link; the bar link is always visible anyway.
- CSP: add `https://www.muxsinjon.uz` to `frame-src` in the page CSP config. Nothing else is added.
- Alternative not taken: a redirect to muxsinjon.uz/dev (the owner asked for a frame on this site).

## 4. Steps

- [x] `feat: add dev page route and metadata` (title "Muxsinjon — MyHuquqPro.uz", description, canonical, hreflang via plan 017 helper if present, else plain `metadata`)
- [x] `feat: add dev frame with loading and fallback`
- [x] `feat: allow muxsinjon.uz in frame-src`
- [x] `feat: link footer credit to /dev` (uz "Muxsinjon tomonidan ishlab chiqilgan", ru "Разработано Muxsinjon", en "Developed by Muxsinjon")
- [x] `feat: add dev frame header check` (`scripts/check-dev-frame.sh`: fails if the response has `X-Frame-Options` or a `frame-ancestors` that excludes `https://myhuquqpro.uz`; run by hand and in plan 021, not on every push)
- [x] `test: dev page states and e2e`

## 5. Files

| File | Project / layer | Change |
| ---- | --------------- | ------ |
| `front/app/[locale]/dev/page.tsx` | route | new |
| `front/src/views/dev/ui/{dev-page,dev-frame,owner-bar}.tsx`, `model/use-frame-status.ts` | views | new |
| `front/src/shared/config/site.ts` | shared | `DEV_FRAME_URL`, `OWNER_SITE_URL` |
| page CSP config from plan 005 (e.g. `front/src/shared/config/csp.ts`) | shared | `frame-src` entry |
| `front/src/widgets/site-footer/ui/*` | widgets | credit link |
| `front/src/shared/i18n/messages/{uz,ru,en}.json` | shared | `dev.*`, `footer.credit` |
| `scripts/check-dev-frame.sh` | root | new |
| `front/e2e/dev.spec.ts` | e2e | new |

## 6. Acceptance criteria

- [x] `bash scripts/verify.sh changed` passes
- [x] Front: states (loading, loaded, fallback after 10 s), uz/ru/en, 1440/768/390, no console errors from our origin (`51 passed` across `dev.spec.ts`, `seo.spec.ts`, `shell.spec.ts`)
- [x] `code-reviewer` SHIP · `security-reviewer` SECURE
- [x] knowledge-base and codebase map updated
- [x] At 1440x900 and 390x844 the iframe bottom edge equals the viewport bottom (±1 px) and the page has no scrollbar
- [x] Response CSP for `/dev` contains `frame-src` with `https://www.muxsinjon.uz` and no wildcard; other pages keep the same `frame-src` list as before plus this host only
- [x] With the frame URL blocked in Playwright (`route.abort`), the fallback card with a working link appears within 11 s (E2E stalls the route; see Section 7)
- [x] Footer credit on every public page links to `/dev` (`/ru/dev`, `/en/dev` per locale)
- [x] `scripts/check-dev-frame.sh` exits 0 on the build day (verified 2026-12-09)
- [x] `/dev` first-load JS < 150 kB gzip (`148.49 KiB` gzip); `/dev` is in the sitemap (plan 017)

## 7. Risks and notes

- If muxsinjon.uz later sends `X-Frame-Options` or `frame-ancestors`, the frame goes blank; the bar link still works. Owner controls both sites, so the fix is on muxsinjon.uz.
- Lighthouse for `/dev` measures a third-party page; plan 019 excludes it from score budgets.
- Chromium `route.abort()` fires `onLoad` on `chrome-error://`, so `front/e2e/dev.spec.ts` simulates an unresponsive frame by stalling the route (`() => {}`) rather than aborting it.
- Moving public/auth/admin routes into `app/[locale]/(public)/` and using leaf imports in `views/dev` keeps `/dev` isolated from `NextIntlClientProvider`/`QueryProvider`/`SiteHeader` and keeps `/dev` first-load JS at `148.49 KiB` gzip.
- Shipped in commits `41d0fbe..0d98368` (CI run `48371770289`).
