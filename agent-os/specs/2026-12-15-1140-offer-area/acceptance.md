# Acceptance: Offer area and distance (B62)

Sources: `reference/product-spec.md` F2 ("general area (city or ZIP), estimated distance,
urgency"), F1 ("Google Places autocomplete"), 8.6 (customer details only on the tech's own active
job); `reference/v0-acceptance.md` F2 ("Before accepting, a tech sees only job type, city and
urgency. Full address and phone never reach the device (checked in the API)"); ADR 0019 (Places
only). Design: `design/mobile/job-offer` (Offer / New). Database lines become pgTAP in
`supabase/tests/offer_area.sql`; API lines vitest in `apps/api/src/modules/{jobs,dispatch}` and
`integrations/maps`; app lines vitest in `apps/mobile/src/features/tech-job/offer.test.ts`.

## Places (maps port)

- [ ] Given a picked suggestion, when the Google adapter resolves it, then it asks for `formattedAddress,location,addressComponents` and answers the city (`locality`, else `sublocality_level_1`, else `postal_town`) and the ZIP (`postal_code`)
- [ ] Given place details with no city or ZIP component, when resolved, then city or postalCode is null
- [ ] Given the fake adapter, when an address is resolved, then it answers a city and a ZIP
- [ ] Given an owner, when they resolve an address, then the answer has `city` and `postalCode`

## Saving the place

- [ ] Given an owner, when they create a job with a `place`, then the job's place is saved with its city, ZIP, lat and lng
- [ ] Given an owner, when they create a job with no `place`, then no place is saved
- [ ] Given a replay of a job already made (create_job answers `existing`), when it has a `place`, then the place is not saved again
- [ ] Given a `place` with lat out of range, or a city over 100 characters, when the owner creates a job, then the answer is 400 at `place.<field>` and no job is made
- [ ] Given a job with a place, when the owner edits the address with a new `place`, then the new place replaces the old
- [ ] Given a job with a place, when the owner edits the address with no `place`, then the place is cleared
- [ ] Given a job with a place, when the owner edits other fields only, then the place stays
- [ ] Given an edit with `place` and no `address`, when sent, then the answer is 400 at `place`
- [ ] Given a customer with jobs that have places, when the owner erases the customer, then those places are deleted

## Offer area

- [ ] Given an open offer for a job with a place, when the tech gets the offer, then `area` is the city
- [ ] Given a place with no city, when the tech gets the offer, then `area` is the ZIP
- [ ] Given a job with no place, when the tech gets the offer, then `area` is null
- [ ] Given any offer, when the tech gets it, then the answer has no street, unit, lat or lng

## Offer distance

- [ ] Given an open offer for a job with a place, when the tech sends their position, then `miles` is the straight-line distance rounded to 0.5 (coarse, so many calls cannot pin down the door)
- [ ] Given the tech at the job's point, when they measure, then `miles` is 0
- [ ] Given a job with no place, when the tech measures, then `miles` is null
- [ ] Given a position out of range, when the tech measures, then the answer is 400 at `from.lat` or `from.lng`
- [ ] Given a measure request, when it is logged, then the log has no lat or lng
- [ ] Given a tech who measured one job 10 times this hour, when they measure it again, then the answer is 429 `rate_limited` and the database is not asked; another job or another tech has its own count
- [ ] Given two points 1 degree of latitude apart, when the distance is worked out, then it is 69 mi (0.5 mi steps)

## Offer card (app)

- [ ] Given an open offer with area "Brooklyn", 2.5 mi and no time, when the card is built, then the meta line is "Brooklyn · 2.5 mi · Now"
- [ ] Given an open offer with no area and no distance, when the card is built, then the meta line is only the time
- [ ] Given location not granted, when the offer screen opens, then it does not ask for location and shows no distance
- [ ] Given the distance call fails or the phone is offline, when the offer screen opens, then the card shows without distance and Accept still works
- [ ] Given the distance call throws, when the offer screen opens, then only the error's name is logged (never the point)

## Permissions

- [ ] Given a tech with no offer for the job, when they get the offer or measure, then the answer is 404
- [ ] Given a tech who declined, accepted, or whose offer was taken, when they measure, then the answer is `not_found` (the point only while their offer is open)
- [ ] Given a business the caller is not in, when they measure, then the answer is 404
- [ ] Given an owner without `job.accept` rights in a business (a role with it removed), when they measure, then the answer is 403
- [ ] Given a tech, when they create or edit a job with a `place`, then the answer is 403 and no place is saved
- [ ] Given the API role and `authenticated`, when the grants are checked, then `authenticated` cannot read `jobs.job_places` and the API role runs only `jobs.save_place` and `dispatch.offer_point` of the new functions
- [ ] Given business A's job, when business B's owner saves a place for it, then the answer is not found and nothing is saved

## Out of scope

- New job and edit job screens sending `place` (open PR #271 holds `features/new-job`): follow-up row
- Area and distance in the push text
- Driving distance or time (Routes API is not allowed by ADR 0019)
- Neighborhood names (the design shows "Park Slope"; the spec says city or ZIP)
- Places for jobs made before this
