# Acceptance: Owner web makes new record ids with `uuidv7` (B287)

Each line becomes one test with the same words. Tests are written before code.
Sources: product spec 8 ("UUIDv7 ids made on the device"), contract `createJob.id` and
`createBusiness.id` ("Made on the device (UUIDv7)"), B184 Out of scope. DOM tests (vitest,
happy-dom) in `apps/web/src/features/new-job/new-job-drawer.dom.test.tsx` and
`apps/web/src/features/setup/set-up.dom.test.tsx`; checked with `isUuidV7` from `@jovi/shared`.

## New job drawer

- [x] Given no saved draft, when the drawer opens and Create job is pressed, then `createJob` gets a job id that is a UUIDv7
- [x] Given a draft saved in the tab with a v4 job id, when the drawer opens and Create job is pressed, then `createJob` gets that same v4 id
- [x] Given the drawer is open, when address suggestions are asked, then the session token is not the job id

## Setup

- [x] Given good fields, when "Continue" is pressed, then `POST /v1/businesses` gets an id that is a UUIDv7
- [x] Given the business was made but `PATCH` failed, when "Continue" is pressed again, then the same UUIDv7 id is sent (already covered by the same-id line; the new check is that it is a UUIDv7)

## Permissions

- No route and no permission change. The API still checks every action; the id is only the
  row's key (owner vs tech and business A vs B are covered by the existing route tests)

## Out of scope

- Setup step 2 row key (`use-setup-job-types.ts`): a React key, never sent; `addJobType` takes
  no id and the database default makes a UUIDv7
- Idempotency keys (`web-api.ts` and `web-session.ts` client `newId`, settle key, correction
  key), the device id and the place lookup session token: not record ids, stay
  `crypto.randomUUID()` as B184 decided (the phone does the same)
- Old ids: drafts and businesses with v4 ids are not changed
