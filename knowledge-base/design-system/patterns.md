# Patterns

## Public shell

```
┌ SiteHeader card: logo · nav · UZ RU EN · Kirish ┐
├ page content (max 1520, cards on canvas, 16–32 gutters)
└ SiteFooter
  MobileTabBar fixed at the bottom on phones
```

- Nav: Imtihon, Testlar, Kurs, Maqolalar, Do'kon, Ko'proq (dropdown: Duel, Video, Audio, Shpargalka, Legal English, Maslahat). Active item: primary-soft pill.
- Pages do not repeat the page title in the header.

## Home

Order: level check hero, stats, materials, topics (timer select in the heading), latest articles + paid service card, search, DTM calculator + leaderboard, sections hub, FAQ. A failed shop or article fetch hides that block only.

- Hero, no level: heading, level check button, exam button, grade scale with DTM points.
- Hero, with level: best grade marked on the scale, percent to the next grade, mistakes link. At A+ the exam button leads.

## Result page

Demo, practice, exam: under the summary, "Keyingi qadam" (up to 3 topics under 70% with a topic test and the related article if any; none weak → exam link), then 3 materials, then the review.

## Admin shell

Reference-kit app shell: sidebar card (270px) + header card + toolbar + `DataTable`. Admin only, `/admin/*`, not indexed. Site header, footer and tab bar are hidden on `/admin` (`LocaleShell`). Sections: `widgets/admin-shell/model/sections.ts`.

- Edit forms open in a side `Sheet` over the `DataTable`; destructive actions use `ConfirmDialog`.
- Ordered lists (cheatsheet, laws, terms, collocations, cases, videos, shop, lectures): rows with `MoveButtons` (up/down), one reorder request with the ordered ids.
- Translatable fields use `LocaleTabs` (uz, ru, en); uz is required.

## Test flow

- Topic list → mode choice (Mashq / Imtihon) → `QuestionCard`.
- Practice: select an option → the server answers → correct/wrong state + explanation → Next. Keyboard: 1–4 or A–D select, Enter next.
- Exam: `ExamBar` sticky on top, no feedback until finish, confirm dialog on finish with unanswered count, then `ResultSummary`.
- Refresh resumes the attempt from the server.

## Reading

Articles and lectures: reading width 720, `text-reading`, headings from the type scale, table of contents on wide screens, reading time, related articles at the end.

## Forms

- Floating-label fields stacked with 12–16 gaps; errors under the field; server error in `FormError` above the actions.
- Primary action full width on phones. Submit uses `loading`.

## Feedback

Success → toast. Recoverable error → toast with retry. Destructive → `ConfirmDialog`. Locked by PRO → `ProLock`, never a dead button.

## States

Loading = skeletons of final size · empty = `EmptyState` with a next step · error = `ErrorState` with retry · offline answer submit = retry kept, answer not lost.

## Numbers and dates

Scores `23 / 30`, percent without decimals, coins with thin-space thousands (`1 240`), dates `DD.MM.YYYY`, durations `mm:ss`. All with `tabular-nums`.

## Responsive

- ≥ 1024: header nav inline; topic grid 3 columns.
- 768: 2 columns; nav collapses into a sheet.
- < 768: 1 column, `MobileTabBar`, sticky bottom action on question screens.
