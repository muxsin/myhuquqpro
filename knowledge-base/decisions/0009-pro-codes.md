# 0009 · PRO by manual codes

**Context.** The legacy site lists valid PRO codes in the browser. Payments stay manual: the user pays through Telegram, the admin gives a code.

**Decision.**
- Admin creates codes in the admin panel: duration in days, max uses (default 1), optional expiry date, note.
- The code is shown once on creation; only its hash is stored.
- Redeem: logged-in user, rate-limited (5 tries per 15 min per user and IP), in a transaction; extends `pro_until` from the later of now or the current end.
- PRO is checked on the server for every gated resource.

**Consequences.** Old legacy codes do not work in the new system.
