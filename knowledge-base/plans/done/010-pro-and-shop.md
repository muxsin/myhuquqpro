---
id: 010
title: Add server-checked PRO and the shop page
status: done
depends: [006]
created: 2026-12-02
updated: 2026-12-08
---

# 010 · PRO and shop

## 1. Goal

PRO is time-limited and server-checked: users redeem admin-made hashed codes or spend 5 000 coins for 30 days; the UI shows PRO status and locks; the shop lists the 15 items and sends orders to Telegram.

## 2. Spec and decisions

- ADR 0009: codes made by admins (days, max uses, optional expiry, note), shown once, stored as hash; redeem signed in, 5 tries per 15 min per user and per IP, in a transaction; extends `pro_until` from the later of now or the current end.
- Locked contract: zero DB migrations needed (`pro_codes`, `pro_events`, `ledger`, `users.pro_until`, `users.coins >= 0`, `shop_items` already exist); errors `PRO_CODE_INVALID` 422 (constant message for unknown/revoked/expired/used-up/empty), `PRO_CODE_ALREADY_USED` 409 (checked before `uses_count >= max_uses` so single-use retry by same user returns 409), `NOT_ENOUGH_COINS` 409 (`buyWithCoins` checks `ledger` replay before `coins < 5000`); `ProLock` stays in `entities/user` with an `offerContent` slot for FSD purity; `GET /api/shop` returns `{ items }`.
- Q1: admin sets days per code (default 30); coins buy 30 days. Q2: `HUQUQ2026`, `PRO2026`, `SERTIFIKAT` removed everywhere, incl. the "Sinov uchun tayyor PRO kodi" box and toasts. Q3: max uses 1 by default.
- spec/07: coin purchase is one transaction (check balance, debit, set PRO); XP unchanged. Shop: exactly 15 items `sp1`-`sp15` with today's titles, categories and prices; chips Barchasi, Test bazasi, Kitoblar, Hujjat namunalari (Xizmat and Audio only under Barchasi); no order records, no online payment (spec/11 "add nothing", out of scope).
- Order modal text (spec/07 L8): write to +998 99 514 71 48, Telegram @Nodirbek_Jalilov or jnbek93@gmail.com, pay to card 8600 3329 8588 3945 (Jalilov N.), send the receipt, the file or code is then delivered.
- Recommendation (owner to confirm): the confirm button opens `https://t.me/Nodirbek_Jalilov?text=<order text>` in a new tab and copies the same text to the clipboard. Today it only shows a toast and does nothing.
- database.md: `pro_codes`, `pro_events`, `ledger` (reason `pro_purchase`), `shop_items`, `users.pro_until`, `coins >= 0`.

## 3. Approach

`modules/pro`: code helpers (format `XXXX-XXXX-XXXX` from `23456789ABCDEFGHJKLMNPQRSTUVWXYZ`; normalise by trim, upper case, drop spaces and dashes; SHA-256 of the normalised code), `createCode` exported for the admin panel (plan 015), `redeem`, `buyWithCoins`, `isActive(user)` (`pro_until > now()` or role admin) exported for plan 008. Both writes lock the user row (`FOR UPDATE`), write `pro_events`, and set `pro_until = greatest(now(), pro_until) + days`. Coin purchase also writes `ledger (-5000 coins, 0 xp, 'pro_purchase', requestId)`; the unique key makes a replay a no-op. `modules/shop`: cached read of `shop_items`. Front: `/pro` page, PRO badge, `ProOffer`, `ProLock`, `/dokon` ISR.
Alternatives: plain-text codes (ADR 0009); refusing coin purchase while PRO (legacy rule, but with durations an extension is safe and expected).

## 4. Steps

- [x] constants `backend/src/core/config/constants.ts`: `PRO_COIN_PRICE 5000`, `PRO_COIN_DAYS 30`, `PRO_CODE_DEFAULT_DAYS 30`, `PRO_REDEEM_LIMIT 5 / 15 min`
- [x] `backend/src/modules/pro/pro-code.ts` (generate, normalise, hash, hint) + unit tests
- [x] `backend/src/modules/pro/pro.{repository,service}.ts`: `createCode`, `redeem`, `buyWithCoins`, `isActive`
- [x] `backend/src/modules/pro/pro.{routes,controller,schema}.ts`: `POST /pro/redeem` `{ code }`, `POST /pro/buy-with-coins` `{ requestId }`; Redis rate limit keys per user and per IP
- [x] backend tests `pro.test.ts`: brute force, revoked, expired, used up, same user twice, concurrent buys, replayed `requestId`, rollback
- [x] `backend/src/modules/shop/shop.{routes,controller,service,repository,schema}.ts`: `GET /shop` active items by position, Redis `mhp:shop:list` (1 h, cleared on admin write), test
- [x] front `entities/user`: `isPro(session)`, `ProBadge` ("PRO" / "Bepul" in `widgets/site-header`), `ProLock` (lock badge + reason, opens `ProOffer`), subscription tile "PRO faol · DD.MM.YYYY gacha" / "Bepul"
- [x] front `features/redeem-pro-code` (`ProOffer`: benefits list, code field, accent "Faollashtirish", Telegram contact line), `features/buy-pro-with-coins` (`ConfirmDialog` "5 000 coin evaziga 30 kun PRO", disabled with reason under 5 000)
- [x] front `views/pro` (`/pro`): status, until date, `ProOffer`, coin purchase; invalidates session on success
- [x] front `entities/shop-item` (Zod model, api, `ShopItemCard`: category badge, price "49 000 so'm", title, description, "Buyurtma berish")
- [x] front `features/order-shop-item` (`OrderDialog` with the spec/07 text, contacts from `front/src/shared/config/contacts.ts`, confirm opens Telegram and copies)
- [x] front `views/shop` (`/dokon`, ISR, tag `shop`): chips via `?category=`, grid 3/2/1 columns
- [x] remove demo codes: grep front messages and seed for the three legacy codes; add a lint test that fails if they appear
- [x] e2e `front/e2e/pro.spec.ts` (redeem test code, badge flips, exam lock opens) and `shop.spec.ts` (filter, order dialog)
- [x] docs: api.md, database.md, spec/07 link, codebase map

## 5. Files

| File | Project / layer | Change |
| ---- | --------------- | ------ |
| `backend/src/core/config/constants.ts` | backend core | PRO constants |
| `backend/src/modules/pro/{pro.routes,pro.controller,pro.service,pro.repository,pro.schema,pro-code}.ts` | backend module | codes, redeem, coins |
| `backend/src/modules/shop/{shop.routes,shop.controller,shop.service,shop.repository,shop.schema}.ts` | backend module | shop list |
| `backend/src/modules/{pro,shop}/*.test.ts` | backend tests | cases below |
| `front/src/entities/{user,shop-item}/` | front entities | PRO UI, shop item |
| `front/src/features/{redeem-pro-code,buy-pro-with-coins,order-shop-item}/` | front features | actions |
| `front/src/views/{pro,shop}/` + `front/app/[locale]/{pro,dokon}/page.tsx` | front views | pages |
| `front/src/widgets/site-header/` | front widgets | PRO badge |
| `front/src/shared/config/contacts.ts` | front shared | phone, Telegram, email, card |
| `front/e2e/{pro,shop}.spec.ts` | e2e | main flows |

## 6. Acceptance criteria

- [x] `bash scripts/verify.sh changed` passes
- [x] Backend tests: success, 401/403/404/422, abuse cases
- [x] Front: states (loading, empty, error, locked), uz/ru/en, 1440/768/390, no console errors
- [x] `code-reviewer` SHIP · `security-reviewer` SECURE
- [x] knowledge-base and codebase map updated
- [x] Valid 30-day code, user not PRO → `pro_until = now + 30 d`; user PRO until D → `D + 30 d`; one `pro_events` row; `uses_count + 1`
- [x] Unknown, revoked, expired and used-up codes all → 422 with the same message; same user, same code → 409
- [x] 6th redeem try within 15 min from one user or one IP → 429
- [x] Database and logs hold only the hash and last 4 characters; `code` is redacted in request logs
- [x] 4 999 coins → 409 `NOT_ENOUGH_COINS`; 5 000 coins → coins 0, XP unchanged, `pro_until` + 30 d, ledger `-5000`
- [x] Two parallel buys with 5 000 coins → one succeeds; replayed `requestId` → no second debit
- [x] `GET /shop` returns exactly 15 items `sp1`-`sp15` in order with integer `price_uzs` equal to spec/07 (sp1 49 000, sp9 19 000, sp14 149 000) and today's categories
- [x] Shop shows 4 chips; Xizmat (sp14) and Audio (sp15) only under Barchasi
- [x] `HUQUQ2026`, `PRO2026`, `SERTIFIKAT` (as codes) appear nowhere in front, backend or seed; redeeming them → 422
- [x] No "PRO off" button; header badge and profile tile change within one session refetch after redeem

## 7. Risks and notes

- Owner question: Telegram prefilled-text link as the order confirm (recommended) or copy-only. Older Telegram clients ignore `?text`, hence the clipboard copy.
- Owner question: Q16 keeps donate cards in the footer only; this plan keeps the card number inside the order dialog because it is the payment step, not a donate block.
- Codes are created by admins in plan 015; until then tests and staging call `pro.service.createCode`.
- Shop items are seeded by plan 004; shop item editing is plan 015.
- Commits: `8e433fa..dc63e1c` (`code-reviewer` SHIP after docs update, `security-reviewer` SECURE).
