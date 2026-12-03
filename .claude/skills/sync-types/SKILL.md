---
name: sync-types
description: Keeps API request and response shapes identical between the backend (Zod schemas, the source of truth) and the front (entity api Zod schemas). Use whenever an endpoint's input or output changes, or when front and backend disagree about a shape.
---

# Sync API types

The backend Zod schema is the contract (ADR 0002). The front re-declares it with Zod and parses every response, so a mismatch fails loudly.

1. Backend schema: `backend/src/modules/<domain>/<domain>.schema.ts`.
2. Front copy: `front/src/entities/<entity>/api/` (or `features/<feature>/api/`).
3. Compare field by field: name, type, optional vs nullable, enums, integer vs number, ISO date strings, `I18nText` shape.
4. Update the front schema and inferred types; fix the compile errors it reveals.
5. Keep the sync test green (it compares both schemas on sample payloads); add a payload for the changed endpoint.
6. A breaking change (renamed or removed field) lands in backend and front in the same push.

Ids are strings, money and coins are integers, dates are ISO strings on the wire.
