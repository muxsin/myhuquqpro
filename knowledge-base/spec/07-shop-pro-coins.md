# 07 · Shop, PRO and Coins
Shop is a static catalogue of 15 paid items ordered manually via Telegram/phone/card; PRO is a client-side flag unlocked by a shared code, by 5 000 coins, or by the admin. Source refs are `index.html` line numbers.

## Screens
- Shop view `view-shop` (L996-1013), title "Huquqiy materiallar do'koni".
  - Filter chips: Barchasi, Test bazasi, Kitoblar, Hujjat namunalari.
  - Grid of cards: category pill, price, title, description, "Buyurtma berish →" button.
- Order modal (L4217): text says to write to +998 99 514 71 48, Telegram @Nodirbek_Jalilov or jnbek93@gmail.com, pay to card 8600 3329 8588 3945, send the receipt, file/code is then delivered.
  - Confirm button only shows toast "Buyurtma ma'lumoti nusxalandi: <title>"; nothing is copied, stored or sent.
- PRO panel, view `manage` (nav label "PRO / Admin"), visible to everyone (L1445-1487):
  - Status pill "Bepul rejim" / "PRO Faol".
  - Box "Sinov uchun tayyor PRO kodi: HUQUQ2026" with copy button.
  - "Coin bilan PRO ochish": button "5 000 Coin evaziga ochish".
  - Code input + "Faollashtirish".
  - When PRO: green box "PRO kirish faol!" with "Chiqish" button that turns PRO off locally.
  - Second card in same view (question bank tools) is admin tooling, see 08.
- PRO indicators: header badge "PRO"/"Bepul", home tile "Obuna holati" (also prints demo code HUQUQ2026), profile tile "Obuna".
- Locked exam: clicking "Milliy Sertifikat Imtihoni (45 savol • 90 daq)" without PRO -> warning toast "…Sinov kodi: HUQUQ2026" and redirect to `manage`.
- Other paid offers outside the shop (Telegram links, not in SHOP_ITEMS):
  - Audio view "Audio-Kanalga ulanish (89 000 so'm)" (L870).
  - Blog banner "Buyurtma berish (Telegram)" for article publishing.
- Donate card 8600 3329 8588 3945 (Jalilov N.) with copy buttons: home, footer, article reader.

## Rules
- SHOP_ITEMS (L4082): 15 items, fields `id, category, title, price, desc`. Price is a display string in so'm; there is no numeric price, no coin price, no stock, no images.

| id | category | title (short) | price |
|---|---|---|---|
| sp1 | Test bazasi | Milliy Sertifikat 800+ savollar bazasi (PDF+DOCX) | 49 000 |
| sp2 | Kitob | 2026 Konstitutsiya va Kodekslar konspekti | 35 000 |
| sp3 | Hujjat | Mehnat va kadrlar hujjatlari (25 namuna) | 39 000 |
| sp4 | Hujjat | Fuqarolik va oila sud arizalari namunalari | 29 000 |
| sp5 | Test bazasi | PRO obuna — 1 oylik kirish kodi | 25 000 |
| sp6 | Kitob | Kazuslar va mantiqiy masalalar yechimlari | 32 000 |
| sp7 | Hujjat | Kichik biznes / MChJ ta'sis hujjatlari | 55 000 |
| sp8 | Test bazasi | 12 soha bo'yicha ochiq savollar (200 ta) | 28 000 |
| sp9 | Kitob | Huquqiy atamalar va muddatlar shpargalkasi | 19 000 |
| sp10 | Hujjat | Uy-joy ijara va oldi-sotdi shartnomalari | 25 000 |
| sp11 | Kitob | 40 qonun savol-javob qo'llanma (1-qism) | 45 000 |
| sp12 | Kitob | 40 qonun savol-javob qo'llanma (2-qism) | 45 000 |
| sp13 | Kitob | Legal English 500+ atama (PDF) | 39 000 |
| sp14 | Xizmat | Maqola yozish, joylash, Google indekslash | 149 000 |
| sp15 | Audio | Audio kodekslar va 40 qonun (MP3) | 89 000 |

- Category counts: Kitob 6, Hujjat 4, Test bazasi 3, Xizmat 1, Audio 1. Xizmat and Audio have no filter chip (visible only under "Barchasi").
- Buying = manual off-site deal. No order record, no payment, no delivery in the app. Coins cannot buy shop items.
- PRO codes (L2334): `VALID_PRO_CODES = ['HUQUQ2026', 'PRO2026', 'SERTIFIKAT']`.
  - Input trimmed and upper-cased, checked by `includes`.
  - On match: localStorage `huquqtest_pro_unlocked_v1 = true`. Not written to Firestore.
  - Codes are shared, reusable forever, unlimited users, no expiry, not bound to an account.
- PRO by coins (L3390): price 5 000 coins. Requires coins >= 5000 and not already PRO. Deducts coins (XP unchanged), sets local PRO. No cloud sync (see 02 bug).
- PRO by admin: admin toggles `users/{uid}.isPro`; applied on the user's next sign-in/page load. Admin account is always PRO.
- PRO "Chiqish" sets local PRO false for anyone (no server effect).
- PRO has no duration. sp5 is sold as "1 oylik" but nothing expires.
- What PRO unlocks (only gate in code, L2962): the "Milliy Sertifikat Imtihoni" simulator:
  - 45 questions = 32 Y-1 MCQ (bank + extras) + 3 Y-2 case questions (one random set) + 10 open short-answer.
  - Mode `exam`, 90 min timer.
  - Everything else (topic practice, demo, course and its certificate, duel, audio, video, Legal English, cheatsheet, articles) is free.
- Coins: earned only by quizzes (+10 per first-ever correct question, +20 bonus at >=80% with >=5 new); spent only on PRO. Full earning rules in 02.

## Data
- products (seeded from SHOP_ITEMS, read-only for now): id, category, title, price_uzs (integer), description, sort_order. Keep the 15 items exactly.
- pro_codes: code, created_by, created_at, redeemed_by_user_id nullable, redeemed_at nullable, (optional) duration_days.
- users.is_pro (+ pro_source: code | coins | admin, pro_activated_at).
- coin_transactions (recommended for audit): user_id, delta, reason (quiz_reward | pro_purchase | admin), ref_id, created_at; users.coins as cached balance.
- Constants: PRO_COIN_PRICE = 5000; contacts phone +998 99 514 71 48, Telegram t.me/Nodirbek_Jalilov, email jnbek93@gmail.com, card 8600 3329 8588 3945 (Jalilov N.).

## Rebuild notes
- Current PRO security is zero:
  - Valid codes ship in page source.
  - HUQUQ2026 is printed in 4 UI places (home tile, manage panel with copy button, locked-exam toast, wrong-code toast).
  - PRO flag is a localStorage boolean anyone can set.
  - Exam questions are in the bundle regardless of PRO.
- Server-side:
  - Code redemption endpoint (single-use or limited-use codes, bound to user).
  - `is_pro` on user.
  - The certificate-exam endpoint returns questions only to PRO users and grades answers server-side.
- Coin -> PRO must be one DB transaction (check balance, debit, set is_pro); never trust client coin values.
- Codes must be managed by admin (create/list/revoke) instead of a hardcoded array; this is required to keep "manual codes" workable.
- Remove the public demo code and the "Sinov uchun tayyor PRO kodi" box, or confirm it should stay as a free promo.
- Order modal confirm should actually copy something or be removed; recommend copying the order text or opening Telegram. Product decision.
- Manage view mixes user-facing PRO panel with admin tools and monetisation tips ("Pul ishlash uchun maslahat") visible to all; split into user "PRO" page and admin area.

## Open questions
- Is PRO time-limited (sp5 says "1 oylik")? If yes, what duration for codes and for the coin purchase?
- Should HUQUQ2026 / PRO2026 / SERTIFIKAT remain valid as public promo codes after launch?
- Do codes stay reusable (one code for many buyers) or become one code per buyer?
- Should Xizmat and Audio get filter chips? ("Add nothing" suggests leave as is.)
