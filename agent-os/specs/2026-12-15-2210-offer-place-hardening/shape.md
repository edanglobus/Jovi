# Shape: Offer place hardening (B209, B62 follow-up, F2)

## Why

B62 (#273) shows the offer's area and a straight-line distance. Its reviews left three gaps:

1. **Distance cap per offer life.** The cap is 10 per tech and job per hour (B178 made it shared
   across API instances). An open offer can live for hours or days, so a tech can still send
   many made-up `from` points and cross the 0.5 mi rings to find the customer's door before
   accepting. Count in the database, per offer, for the offer's whole life
2. **Real database test.** Create, edit and replay with `place` are tested only with fake repos.
   One `*.db.test.ts` runs the real SQL (`jobs.save_place` in the create transaction, replay,
   `offer_view` area, `offer_point` and the cap across two API apps)
3. **Area once closed.** `dispatch.offer_view` answers `area` for declined, taken, canceled and
   handed back offers. A tech who is out of the job has no reason to see it; show it only while
   the offer is open (accepted: the full job shows the address)

## Data (new migration, version `20261215221000` or the next free one)

New table `dispatch.offer_measures`, one row per offer that was measured:

| Column        | Type                 | Rule                                        |
| ------------- | -------------------- | ------------------------------------------- |
| `business_id` | uuid not null        | FK `identity.businesses`                    |
| `offer_id`    | uuid not null        | FK `dispatch.job_offers (id)`               |
| `sent_at`     | timestamptz not null | the offer's `sent_at` this count belongs to |
| `hits`        | integer not null     | 1..10                                       |

Primary key `(business_id, offer_id)`. RLS on, no grants to `authenticated` or `jovi_api`: only
`dispatch.offer_point` (definer) writes it. Signal-like (ids and a count, no personal data): no
audit trigger (each measure would write an audit row), excluded by name in `audit_log.sql`, like
`platform.outbox`. No `deleted_at`. Erase needs nothing: no personal data.

`dispatch.offer_point` replaced (now volatile): after the open-offer check, when the job has a
place, one atomic upsert takes a hit. A row whose `sent_at` differs from the offer's (offer sent
again after `taken`) starts again at 1. At 10 hits it answers `{outcome: 'rate_limited'}` and
counts nothing. No place: `found` with null point, nothing counted. Closed or missing offer:
`not_found`, nothing counted (order unchanged: permission, open offer, then the count).

`dispatch.offer_view` replaced: `area` only while `answer is null`, else null (the key stays, so
the answer shape does not change).

## API (`modules/dispatch`)

- `adapters/db/offers.repo.ts`: `point` answer adds `{outcome: 'rate_limited'}`
- `application/measure-distance.ts`: passes it as an error `rate_limited`
- `dispatch.routes.ts`: answers 429 `rate_limited` (`rateLimited("offer_distance_per_offer")`).
  The hourly shared limiter stays in front: it also counts `not_found` calls and keeps floods off
  the database
- No contract change: 429 `rate_limited` is already in `measureOfferDistance`

## Tests

- pgTAP `supabase/tests/offer_place_hardening.sql`; `offer_area.sql` lines that read a closed
  offer's area change to null
- `apps/api/src/modules/jobs/adapters/http/create-job-place.routes.db.test.ts` (real Postgres,
  `startTestDb`, two `db.app()` for two instances)

## Out of scope

- Push text area and distance (B208)
- A message to the tech when the cap is reached (product question); the app shows no distance
- Changing the cap number or the 0.5 mi steps
