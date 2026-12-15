# Shape: New job sends the picked place (B207, F1, F2, ADR 0019)

## Scope

B62 gave the offer an area (city, else ZIP) and a distance, from a `place` saved with the job.
No screen sends one yet (B62 Out of scope), so every offer shows no area. Now the New job form
sends the `placeId` of the suggestion the owner picked, and the API looks the place up itself
and saves its city, ZIP and point. Sources: product-spec F1 "Google Places autocomplete", F2
"general area (city or ZIP), estimated distance"; v0-acceptance F2; ADR 0019 (Places API (New)
only); B62 spec `2026-12-15-1140-offer-area`.

Why the API resolves it, not the phone: "the app shows, the API decides". A point sent by the
phone could be anything; a `placeId` is looked up in Places by the API, so the saved city, ZIP
and point always come from Places. So the `place` body field from B62 goes away (no screen or
caller sends it yet) and `placeId` takes its place.

No new screen and no new UI: the design (`design/mobile/owner-companion-new-job`, Full form,
Address required, Street field with suggestions) is unchanged. The pick is remembered with the
draft and sent with Create job.

## Routes (changed bodies only, no new route)

| Route                              | Change                                                                                                                                                                                                                                                        |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `createJob` POST `/v1/jobs`        | body: `place` removed; adds optional `placeId` (same rule as `resolveAddress`: `^[A-Za-z0-9_-]{1,300}$`). The API resolves it and saves the place; unknown place, maps down or over the address limit: the job is saved with no place (never a failed create) |
| `editJob` PATCH `/v1/jobs/{jobId}` | body: `place` removed; adds optional `placeId`, only with a new `address` (else 400 at `placeId`). New address with `placeId`: the resolved place replaces the old one; if it can't be resolved, the place is cleared. New address without: cleared           |

Answers and error codes do not change. `addressPlaceSchema` stays (internal type of the saved
place), it is just no longer in a request body. `test-writer` runs `pnpm contract` and stages
`apps/api/openapi.yaml`.

## API (`apps/api/src/modules/jobs`)

- New `application/place-lookup.ts`: `placeFor(userId, businessId, placeId)` checks the live
  `job.create` right (B29, before the paid call), resolves with a fresh session token (the
  phone's search session already ended at its pick), and answers `AddressPlace | null`. Any
  failure (`unavailable`, `not_allowed`, unknown place) answers null and logs only the reason,
  never the place id, address or point
- `create-job.ts`: after the custom field check, `placeId` -> `place` for the repo. The repo
  saves it only on `created` (B62), unchanged
- `edit-job.ts`: new address with `placeId` -> resolved place, or `null` (clear) when it fails
- Places budget: the create and edit lookups count on the same per-caller address limit as
  suggest and resolve (60 a minute). `jobs.routes.ts` makes the limiter once and passes it to the
  address, create and edit routes. Over the limit: no lookup, no place, the job still saves
- Cost: one more Place Details (Essentials) call per job made from a pick. Still Places API
  (New) only, so ADR 0019 holds; the $20 budget alert covers it at pilot volume
- No migration: `jobs.save_place` from B62 already saves and clears

## App (`apps/mobile/src/features/new-job/`)

- `form.ts`: the draft adds `picked: { placeId, street } | null` (default null, so older drafts
  still load). `toCreateBody` sends `placeId` only when the street, trimmed, still equals the
  picked street (an apt note does not matter). Changed street: no `placeId`
- `address-search.ts`: `pick` answers `{ street, placeId }`; `placeId` is null for a past
  address. When resolve fails, the street is the suggestion text and the `placeId` is still kept
  (the API tries again on create)
- `hooks/use-address-suggestions.ts` and `hooks/use-new-job.ts`: store the pick on the draft.
  Filling from a customer (B84) or a calendar slot clears `picked` when it changes the street
- Draft storage: `picked` is saved with the draft in secure-store like the street

## Out of scope

- An edit job screen on the phone or web: none exists yet. `editJob` takes `placeId` so the
  screen can send it when it is built
- Copying the place of a customer's past address (the "past address" row sends no `placeId`)
- Places for jobs made before this
- Area and distance in the push text (B208), B62 hardening (B209)
