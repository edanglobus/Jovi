# Acceptance: Owner sees who is unavailable (B149)

Sources: issue #172 point 6 (Edan: "yes, on the board and in the send picker, only for their own
business"), `reference/product-spec.md` F17 ("unavailable tech gets no offers"), the approved
Availability design ("the office sees it on the board"), `reference/v0-acceptance.md` Security
("A user of business A never gets a row of business B"). Database lines become pgTAP in
`supabase/tests/unavailable_techs.sql`; the rest vitest.

## Database

- [x] Given Dani turned availability off and Mike has no row, when the owner reads unavailable techs, then the answer is Dani only
- [x] Given Dani turned availability off and on again, when the owner reads unavailable techs, then the answer is empty
- [x] Given Dani unavailable in business B only, when business A's owner reads unavailable techs, then Dani is not listed
- [x] Given a disabled member or one who lost `job.accept` with an unavailable row, when the owner reads unavailable techs, then they are not listed
- [x] Given a caller without `job.view_all`, when they read unavailable techs, then the database refuses
- [x] Given a business the caller is not in, when they read unavailable techs, then the answer is not found
- [x] Given the new function, when its grants are checked, then only the API role runs it

## API

- [x] Given the contract, when `listUnavailableTechs` is read, then it is `GET /v1/unavailable-techs`, access `job.view_all`, answers 200 `{ techIds }` and lists 400 `validation_failed` and 404 `not_found`
- [x] Given an owner and an unavailable tech, when they get unavailable techs, then 200 with that tech's id
- [x] Given a `businessId` that is not a UUID, when unavailable techs are read, then 400 `validation_failed`
- [x] Given an In progress board row, when it is parsed, then it keeps its techId; a job no one took has techId null

## Send picker (Pick techs)

- [x] Given Dani free and Mike unavailable, when the Pick techs list shows, then Dani reads "Free now" first and Mike reads "Unavailable" last
- [x] Given an unavailable tech's row, when the owner taps it, then it is not ticked and the button stays "Send to 0 techs"
- [x] Given a tech who is unavailable and on a job, when the row shows, then it reads "Unavailable"
- [x] Given the unavailable list fails or the phone is offline, when the free techs load, then the rows show with no mark
- [x] Given the Pick techs step opens, when it loads, then it asks `getFreeTechs` and `listUnavailableTechs` for the same business

## Board (Today)

- [x] Given an In progress job of an unavailable tech, when the board shows, then the row reads "Dani · on the way · Unavailable"
- [x] Given an In progress job of an available tech, when the board shows, then the row reads "Dani · on the way"
- [x] Given the unavailable list fails, when the board shows, then the rows show with no mark and the board does not show an error
- [x] Given the board is asked again, when it refreshes, then the unavailable list is asked on the same schedule and stops with it

## Permissions

- [x] Given a tech (no `job.view_all`), when they get unavailable techs, then 403 `permission_denied`
- [x] Given an owner of business A, when they get unavailable techs of business B, then 404 `not_found`

## Out of scope

- See `shape.md`
