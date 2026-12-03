---
name: api-client
description: Adds typed front access to a MyHuquqPro backend endpoint — Zod-validated api function in an entity or feature, server fetch with revalidate tags or a TanStack Query hook, invalidation and error handling. Use when the front needs to read or write new API data.
argument-hint: <endpoint and what the UI does with it>
---

# Typed API access

1. **Contract:** read the backend `<domain>.schema.ts`. Mirror it with Zod in `front/src/entities/<entity>/api/` (or the feature's `api/`). See `sync-types`.
2. **Server components:** fetch with `API_INTERNAL_URL` and `next: { revalidate, tags }`; tags match `backend/src/core/revalidate/tags.ts`. Parse with the schema.
3. **Client components:** only through `shared/api/http-client.ts` (JSON, `credentials: 'include'`, one refresh on 401, typed `ApiError`). Never raw `fetch` in a component.
4. **Query keys:** one factory per entity (`topicKeys.all`, `.list(params)`, `.detail(id)`).
5. **Hooks** in `model/`: `useQuery` for reads (pass `signal`), `useMutation` for writes; invalidate affected keys on success.
6. **Errors:** 422 details onto form fields; others a short message from i18n; network errors get the network message.
7. **Tests:** parse a valid payload, reject a malformed one, cover hook states with a mocked api function.
