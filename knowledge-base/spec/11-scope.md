# 11 · Rebuild scope

## Owner answers (2026-12-02)

- Rebuild as Next.js + Express + PostgreSQL on the owner's Ubuntu VPS. No Firebase, no data migration.
- Keep product behaviour: languages, login (Google + email/password), sections and fields. Shop and coins stay exactly as they are; add nothing.
- PRO stays manual codes, now admin-made and server-checked.
- Duel: the creator picks `link` or `live` when creating it.
- Owner and developer: Muxsinjon. Nodirbek Jalilov stays the consulting lawyer and support; his contacts stay.
- New `/dev` page: `https://www.muxsinjon.uz/dev` full screen in a frame, plus owner info.
- Cloudflare: future idea only.

## Pending owner answers

Plans use the recommended default until answered.

| #   | Question | Default |
| --- | -------- | ------- |
| Q1  | PRO length per code and for the 5 000-coin purchase | Admin sets days per code (default 30); coins buy 30 days |
| Q2  | Public demo codes (HUQUQ2026, PRO2026, SERTIFIKAT) | Removed |
| Q3  | Codes shared by many buyers, or one per buyer | One per buyer (max uses 1, admin can raise) |
| Q4  | ru/en: whole UI or only today's 21 strings | Whole UI; content stays Uzbek |
| Q5  | Results history (the home page promises it) | Keep: list of finished attempts in profile |
| Q6  | Guests earn coins / progress | Guests practise; coins, XP, notebook only when signed in |
| Q7  | Who writes articles | Admins only; paid guest articles stay a Telegram service |
| Q8  | Audio | Keep browser speech (fixed); MP3 upload later |
| Q9  | Certificates | Only course final ≥ 90%, issued by server, verifiable by code |
| Q10 | National exam grading | Keep today's percent scale (A+ ≥ 90 …) |
| Q11 | Duel same-device mode | Drop; link and live need two accounts |
| Q12 | Live duel timing | Rounds: same question for both, 30 s each |
| Q13 | Link duel: opponent sees creator's score before playing | Yes, as today |
| Q14 | Admins | Owner + jnbek93@gmail.com (Nodirbek Jalilov) |
| Q15 | Top bar weather and live clock | Drop for a calmer header |
| Q16 | Donate card blocks (home, footer, articles) | Keep footer only |

## Fixed in the rebuild, not ported

- Everything client-trusted: PRO flag and codes in the page, coins/XP/score from the browser, admin check in the browser, open article writes, unsigned duel links.
- Stored and DOM XSS through `innerHTML` (articles, videos, ticker, names, duel links).
- Answer options never shuffled (correct answer is B in 544 of 729 questions): options shuffle per attempt.
- Notebook practice crash, open-answer feedback "undefined", exam retry 45 min instead of 90, course retry losing context, certificate at any score.
- Audio and video grids never rendering, global search reading missing fields, Legal English positional ids.
- Fake leaderboard rows, fake weather fallback, stale counts in copy (21, 30, 35).
- 475 KB inline logo, Tailwind CDN at runtime.

## Out of scope for v1

Online payments, order records for shop items, guest article submissions, native apps, comments, push notifications.

## Future ideas (unsorted)

- Cloudflare in front of the VPS.
- MP3 audio per lecture.
- Official exam weighting and grade boundaries.
- Duel ratings and seasons.
- Online payments for PRO.
