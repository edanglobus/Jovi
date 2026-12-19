# Shape: Places cost, one paid lookup per picked job (B226, B207, ADR 0019)

## Why

The B207 review (PR #321) found three problems in `jobs/application/place-lookup.ts`:

1. **Two paid calls per job.** The phone's pick already calls `resolveAddress` (Place Details,
   ends the search session) to fill the street. Create (or edit) then calls Place Details again
   with a fresh token, billed outside the session. Same place, paid twice
2. **Paid calls that save nothing.** A replayed create (same job id, answer `existing`) and an
   edit of a job the caller can't find (other business, wrong id) still make the paid call first
3. **`rights.check` throws.** A database error in the live right check answers 500 on create,
   though the doc comment says any lookup failure still saves the job

Sources: ADR 0019 (Places API (New) only, $20 budget alert), `standards/api/integrations.md`,
`standards/global/errors.md`, B207 spec `2026-12-15-1740-new-job-picked-place` (shape: "Cost:
one more Place Details call per job"; this item removes that extra call), PR #321 review.

## API (`apps/api/src/modules/jobs`)

- **Remember the pick.** When `resolveAddress` answers a place, the API keeps its city, ZIP and
  point for that caller, business and `placeId` in a new table `jobs.picked_places` (upsert, one
  row per business, user and place). Create and edit with a `placeId` read the caller's
  remembered pick first: found and fresh -> saved with the job, no Places call. Not found or
  older than the window -> one paid lookup, as today (fallback, for a pick whose resolve failed
  or a draft kept for days)
- **Window: 24 hours** (default, see below). Older rows are never used, and a daily pg_cron
  sweep deletes them (ADR 0018). The point never reaches a device (RLS on, no grant to
  `authenticated`, like `jobs.job_places`)
- Saving the pick never fails the resolve answer: a save error is logged (reason only) and the
  address is still answered
- **Replay first, then pay.** Create checks the job id before any lookup: a job with that id
  already in the business (replay, or `id_taken`) -> no lookup. Edit checks the job is found in
  the caller's business before any lookup: not found -> 404 as today, no lookup
- **`rights.check` error.** `placeLookup` catches a throw from the live right check: logs the
  reason only, answers null, no Places call. Create still saves the job (a right that is really
  gone is refused by `jobs.create_job` itself, 403 as today)
- No route, contract or answer change. The per-caller address limit stays where it is

## Database (migration `20261219150000_picked_places.sql`)

- `jobs.picked_places`: `id`, `business_id`, `user_id`, `place_id`, `city`, `postal_code`,
  `lat`, `lng`, `resolved_at`; unique `(business_id, user_id, place_id)`; same checks as
  `jobs.job_places`; RLS on, `service_role` only; audit columns like `job_places` (city, ZIP,
  point personal)
- Functions (need `job.create`, like `jobs.save_place`): `jobs.remember_pick(business, place_id,
  place jsonb)` and `jobs.picked_place(business, place_id)` (the caller's own row inside the
  window, else null); a cleanup function on pg_cron daily
- `business_isolation.sql`: add the new table's lines next to the jobs lines

## Defaults chosen (small, reversible)

- 24 hour window: long enough for a New job draft finished the same day, short for keeping a
  Places point outside a job (Google allows lat, lng up to 30 days). One constant to change
- **Google Maps Platform terms.** Places content may not be cached in general; place IDs may be
  kept any time and lat, lng up to 30 days. The pick keeps the place id, the point and the city
  and ZIP the job saves anyway, only to finish the same pick within 24 hours (read only inside
  the window, swept daily), never as a store to search or reuse. If the city and ZIP ever count
  as cached content, narrow the row to place id and point and save the city and ZIP from the
  paid call only
- **Job id check** (`jobs.job_id_state`, job.create): free, here or taken, so create pays only
  for a free id and edit only for a live job of the business. Says no more than `id_taken`
- The pick is per caller: another owner of the same business picking the same place pays once
  more. Simpler and keeps the row tied to who asked

## Out of scope

- The phone: no change (it already resolves on pick and sends `placeId`)
- Moving the address limit to count paid calls only (a remembered pick over the limit still gets
  no place, as today)
- Two creates of the same new job id at the same moment may both pay once (race, rare)
- Area and distance in the push text (B208)
