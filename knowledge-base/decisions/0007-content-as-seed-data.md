# 0007 · Built-in content as seed data

Status: proposed, waiting for the owner's confirmation.

**Context.** The legacy page embeds questions, lectures, articles, cheatsheets, Legal English terms, consulting cases, shop items and ticker lines. User data starts from zero (0015), but this content is the product.

**Decision.**
- A one-time script extracts the built-in content from `legacy/index.html` into JSON files in `backend/seed/content/`.
- A seed command loads them into Postgres idempotently (stable keys, upsert). Admins edit content in the app afterwards.
- Agents never read the seed files; they are data, not docs.

**Consequences.** Nothing written by admins in the old Firestore is carried over.
