# Acceptance: New job sends the picked place (B207)

Sources: `reference/product-spec.md` F1 ("Google Places autocomplete"), F2 ("general area (city
or ZIP), estimated distance"); `reference/v0-acceptance.md` F2; ADR 0019 (Places only); B62 spec
`2026-12-15-1140-offer-area` (Out of scope: "New job and edit job screens sending `place`").
Design: `design/mobile/owner-companion-new-job` (Full form, no change). API lines are vitest in
`apps/api/src/modules/jobs`; app lines vitest in `apps/mobile/src/features/new-job`.

## Create job (API)

- [ ] Given an owner, when they create a job with a `placeId` the fake maps knows, then the job's place is saved with that place's city, ZIP, lat and lng
- [ ] Given an owner, when they create a job with no `placeId`, then maps is not asked and no place is saved
- [ ] Given a `placeId` maps does not know, when the owner creates a job, then the job is created (201) with no place
- [ ] Given maps unavailable or not allowed, when the owner creates a job with a `placeId`, then the job is created (201) with no place and the log has the reason only
- [ ] Given a `placeId` that breaks the rule (`^[A-Za-z0-9_-]{1,300}$`), when sent, then the answer is 400 at `placeId` and no job is made
- [ ] Given a body with a `place` (lat, lng, city) and no `placeId`, when the owner creates a job, then no place is saved (the API never takes a point from the phone)
- [ ] Given a replay of a job already made (`existing`), when it has a `placeId`, then the place is not saved again
- [ ] Given a caller over the address limit (60 a minute, shared with suggest and resolve), when they create a job with a `placeId`, then maps is not asked and the job is created with no place
- [ ] Given a create with a `placeId`, when it is logged, then the log has no place id, address, lat or lng

## Edit job (API)

- [ ] Given a job with a place, when the owner edits the address with a `placeId`, then the resolved place replaces the old one
- [ ] Given a job with a place, when the owner edits the address with a `placeId` maps cannot resolve, then the place is cleared
- [ ] Given a job with a place, when the owner edits the address with no `placeId`, then the place is cleared and maps is not asked
- [ ] Given a job with a place, when the owner edits other fields only, then the place stays and maps is not asked
- [ ] Given an edit with `placeId` and no `address`, when sent, then the answer is 400 at `placeId` and maps is not asked

## New job form (app)

- [ ] Given the owner picks a suggestion, when the pick resolves, then the draft keeps that `placeId` with the filled street
- [ ] Given resolve fails on a pick, when the street is filled with the suggestion text, then the draft still keeps the `placeId`
- [ ] Given the owner picks the past address row, when it fills the street, then the draft has no `placeId`
- [ ] Given a picked street, when the Create job body is built, then it has `address` and that `placeId`
- [ ] Given a picked street with an apt note, when the Create job body is built, then it still has the `placeId`
- [ ] Given the owner changes the street after a pick, when the Create job body is built, then it has no `placeId`
- [ ] Given a typed street with no pick, when the Create job body is built, then it has no `placeId`
- [ ] Given a draft saved before this change, when it is loaded, then it loads with no pick
- [ ] Given a draft with a pick, when it is saved and loaded again, then the pick is still there
- [ ] Given a known customer or a calendar slot that changes the street, when it fills the form, then the pick is cleared

## Permissions

- [ ] Given a tech (no `job.create`), when they create or edit a job with a `placeId`, then the answer is 403, maps is not asked and nothing is saved
- [ ] Given a caller not in the business, when they create a job with a `placeId`, then the answer is 404 and maps is not asked
- [ ] Given an owner whose `job.create` right was removed after the token was made, when they create a job with a `placeId`, then maps is not asked (live check before the paid call)
- [ ] Given business A's job, when business B's owner edits it with a `placeId`, then the answer is not found and no place is saved

## Out of scope

- An edit job screen on the phone or web (none exists yet; the API takes `placeId` for it)
- Copying the place of a customer's past address
- Places for jobs made before this
- Area and distance in the push text (B208); B62 hardening (B209)
