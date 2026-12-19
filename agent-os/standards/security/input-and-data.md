# Input and Data

- Validate every input with zod at the edge (HTTP, webhooks, queue jobs)
- Parameterized queries only. No string-built SQL
- Verify the signature of every webhook before reading it
- Rate limit per user and per IP on login and public routes. Use `platform/rate-limit.ts`
  (`limiter()` on the shared store, B178), never a counter in memory: it counts per instance
- Ask for location only while in use. Store it only on status changes
- Files go to a private bucket under `business_id/`, served by short signed URLs
