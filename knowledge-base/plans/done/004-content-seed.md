---
id: 004
title: Extract legacy content into seed data
status: done
depends: [003]
created: 2026-12-02
updated: 2026-12-04
---

# 004 · Content extraction and seed

## 1. Goal

All built-in legacy content is in versioned JSON seed files and loads into Postgres with one idempotent command.

## 2. Spec and decisions

ADR 0007 (proposed), 0015; spec 01 (counts), 03, 04, 06, 07, 09, 10.

## 3. Approach

A one-time script parses `legacy/index.html` with a JS parser (acorn), finds the known `const` declarations and converts their literal AST nodes to JSON. It never evaluates page code. Output: one JSON file per entity in `backend/seed/content/`. A seed command upserts by stable keys. Agents never read the seed files (denied in settings); tests check counts and shapes.

## 4. Steps

- [x] `backend/scripts/extract-legacy.ts`: TOPICS, DEFAULT_QUESTIONS, CERT_Y1_EXTRA, CERT_Y2_SETS, CERT_OPEN_BANK, LECTURES, DEFAULT_ARTICLES, CHEATSHEET_ITEMS, the 40 laws, LEGAL_EN_TERMS, collocation tips, CONSULTING_CASES, SHOP_ITEMS, DEFAULT_TICKER_LINES; the 6 landing pages from their html files.
- [x] Transforms: text fields to `{ uz }`; lecture paragraphs split into heading + body ("N. Heading: body"); topic emoji icons mapped to lucide names; question `bank` from source array; scenario sets with stable ids; articles to Markdown with slugs; shop prices to integers; ticker lines to `{ text, url }`; legal terms get id = slug of the English term.
- [x] Write `backend/seed/content/*.json` and commit them (the script is kept for reference, not run again).
- [x] `backend/seed/seed-content.ts` + `npm run seed:content`: upsert in one transaction per entity, report counts.
- [x] Zod schemas for each seed file; the seed refuses invalid data.
- [x] Tests: counts (12 topics, 800 + 44 + 12 + 20 = 876 questions, 72 lecture paragraphs, 3 articles, 12 cheatsheet rows, 40 laws, 50 terms, 6 collocations, 4 cases, 15 shop items, 4 ticker lines, 6 landing pages); every question has 4 options and a valid key or accepted answers; running the seed twice changes nothing.

## 5. Files

| File | Project / layer | Change |
| ---- | --------------- | ------ |
| `backend/scripts/extract-legacy.ts` | backend scripts | new |
| `backend/seed/content/*.json` | seed data | generated |
| `backend/seed/seed-content.ts`, `backend/seed/schemas.ts` | backend | new |
| `backend/seed/seed-content.test.ts`, `backend/seed/seed-content.db.test.ts` | backend tests | new |

## 6. Acceptance criteria

- [x] All counts above match exactly.
- [x] No HTML tags or script remain in any seeded text field.
- [x] `npm run seed:content` twice in a row: second run reports 0 changes.
- [ ] Owner spot-checks 10 random questions, 1 lecture and 1 article in the dev app (after 007/009/011).

## 7. Risks and notes

- ADR 0007 accepted 2026-12-03. Using local Homebrew Postgres 18 and Redis (no Docker), so DB tests run live.
- Uzbek apostrophes: content keeps its original characters; the `oʻ`/`gʻ` rule applies to new UI copy only, to avoid changing legal text.
- Duplicate or near-duplicate questions reported by extractor (kept as-is): 15 exact normalized groups (16 pairs) + 6 near-duplicate pairs (Jaccard >= 0.85).
- Commits: `83ecab4..aa71232`.
