# Shape: Offer area and distance (B62, F2, ADR 0019)

## Scope

Before accepting, the tech's offer card shows the general area (city, else ZIP) and about how far
the job is: "Park Slope · 2.4 mi · Now" (design `design/mobile/job-offer`,
`job-offer-offer-new.png`; long text in `technician-state-coverage-offline-and-stress-cases`,
`job-offer-offer-long-content.png`, "4.8 mi away"). Sources: product-spec F2 "Push shows job
type, general area (city or ZIP), estimated distance, urgency"; v0-acceptance F2 "Before
accepting, a tech sees only job type, city and urgency. Full address and phone never reach the
device (checked in the API)".

The area comes from a structured address: when the owner picks a suggestion (B82), place details
also answer the city and ZIP. New job and edit job may send that `place` with the address. A typed
address with no pick has no place: the card shows no area and no distance, as today.

**Distance** is a straight line (haversine) from the phone to the job, computed in the API. No
Maps call: ADR 0019 allows Places only, so driving distance (Routes API) is out. The phone sends
its position in a POST body (never a URL, never logged, never saved); the job's lat, lng never
leave the API. No location permission or no reading: no distance.

## Data (new migration; no change to `jobs.jobs` or `dispatch.job_offers`)

New table `jobs.job_places`, one row per job with a picked address:

| Column        | Type            | Rule                                       |
| ------------- | --------------- | ------------------------------------------ |
| `id`          | uuid PK         | the audit log names rows by `id`           |
| `job_id`      | uuid unique     | FK `(business_id, job_id)` to `jobs.jobs`  |
| `business_id` | uuid not null   | FK `identity.businesses`, equals the job's |
| `city`        | text null       | 1-100 trimmed                              |
| `postal_code` | text null       | 1-20 trimmed                               |
| `lat`, `lng`  | float8 not null | -90..90, -180..180                         |
| `saved_at`    | timestamptz     | default now()                              |

- RLS on, no grants to `authenticated`: read and written only by the functions below, like the
  job address. Audit column list: `city`, `postal_code`, `lat`, `lng` personal (address)
- `jobs.save_place(business, job, place jsonb)` (definer, API role): `null` deletes the row, else
  upserts. The API calls it in the same `asCaller` transaction right after `jobs.create_job` or
  `jobs.edit_job` (those are not changed). Needs `job.create` and the job in the business
- `jobs.offer_place(business, job)` (definer, internal): `{city, postal_code, lat, lng}` or null
- `dispatch.offer_view` replaced: the offer adds `area` (`city`, else `postal_code`, else null)
- `dispatch.offer_point(business, job)` (definer, API role): the job's `{lat, lng}` or null, only
  for the caller's own offer (same checks as `offer_view`, else `not_found`)
- `jobs.erase_customer_details` replaced: also deletes that customer's `job_places` rows
- `business_isolation.sql` and grant tests: the new table and functions in their lists

## Routes

| Route                                                                 | Change                                                                                                                                                                              |
| --------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `resolveAddress` POST `/v1/addresses/resolve`                         | `address` adds `city: string \| null`, `postalCode: string \| null`                                                                                                                 |
| `createJob` POST `/v1/jobs`                                           | body adds optional `place: { lat, lng, city \| null, postalCode \| null }`                                                                                                          |
| `editJob` PATCH `/v1/jobs/{jobId}`                                    | body adds optional `place` (same shape, or `null`). A new `address` without `place` clears it; `place` without `address` is 400 at `place`                                          |
| `getOffer` GET `/v1/jobs/{jobId}/offer`                               | `offer` adds `area: string \| null` (never street, unit, lat or lng)                                                                                                                |
| **new** `measureOfferDistance` POST `/v1/jobs/{jobId}/offer/distance` | access `job.accept`; body `{ businessId, from: { lat, lng } }`; 200 `{ miles: number \| null }` (0.1 mi steps; null: no place); 404 `not_found` as `getOffer`; common 400, 401, 403 |

`measureOfferDistance` and `phonePointSchema` are already in
`packages/shared/src/contract/dispatch.ts`, exported, not yet in `dispatchRoutes` (test-writer
adds it). The other changes are additive fields, made in `build` with their tests.

## Maps port

`PlaceAddress` adds `city: string | null`, `postalCode: string | null`. Google adapter: field mask
`formattedAddress,location,addressComponents` (still Places Details, same Essentials tier, so ADR
0019 holds); `city` = component `locality`, else `sublocality_level_1`, else `postal_town`;
`postalCode` = `postal_code`. Fake: its fixed addresses carry a city and ZIP.

## API

- `modules/jobs`: `create-job.ts` and `edit-job.ts` save `place` through `jobs.save_place` in the
  same transaction; `resolve-address.ts` passes city and ZIP through
- `modules/dispatch`: `offers.ts` maps `area`; new `application/distance.ts` (pure haversine,
  earth radius 3958.8 mi, rounded to 0.1) and `measure-distance.ts`; route in
  `dispatch.routes.ts`. The phone point is never logged

## App (`apps/mobile/src/features/tech-job/`)

- `offer.ts`: the open `OfferCard` adds `area: string | null` and `miles: number | null`; pure
  `offerMeta(card)` gives the parts of "area · 2.4 mi · Now", skipping missing ones
- `hooks/use-offer-distance.ts`: only if location is already granted (`phoneLocation.status()`,
  never asks), one reading, then `measureOfferDistance`; any failure gives null. Reuses
  `hooks/phone-location.ts`
- `OfferScreen.tsx`: the meta line under the job type, as in the design; text via `t()`
  (`techJob.offerMiles` "{{miles}} mi")

## Out of scope

- New job and edit job screens sending `place`: `apps/mobile/src/features/new-job` is in open PR
  #271. Follow-up row once it merges; until then only API callers that send a place get an area
- Area and distance in the push text (messaging, B21): needs the tech's position at send time
- Driving distance or time (Routes API, not allowed by ADR 0019)
- Neighborhood names ("Park Slope" in the design is a neighborhood; the spec says city or ZIP)
- Filling places for jobs made before this
