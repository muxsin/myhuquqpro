# 0017 Admin panel rules

Status: accepted (plan 015)

## Context

Admin writes touch users, PRO codes and every content table. Edge cases needed one answer each.

## Decision

- Blocking yourself or the owner returns 403 `FORBIDDEN`.
- Open questions may have a null `displayAnswer`.
- A real question import with any error returns 422 and writes nothing. Dry run returns the report.
- Import limits: 5 real imports per hour, 30 dry runs per hour, per admin.
- Ticker line text is i18n (`{ uz, ru?, en? }`), not a single string.
- PRO grant has no idempotency key; the UI buttons are guarded against double submit.
- No `created_at` indexes and no trigram index for user search until k6 shows a need.
- Site header, footer and tab bar are hidden on `/admin`.
- Ordered lists reorder with up/down buttons that post the ordered ids, not drag and drop.

## Consequences

Owner and self are protected on the server, not only in the UI. Bad imports are fixed in the file and retried. Admin tables stay unindexed until load data says otherwise.
