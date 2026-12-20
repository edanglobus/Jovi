# Acceptance: New ids are UUIDv7 (B184)

Each line becomes one test with the same words. Tests are written before code.
Sources: product spec 8 ("UUIDv7 ids made on the device (offline create, time-ordered
indexes)"), `scale-1000.md` B184, `reference/infrastructure.md`. Shared lines are vitest in
`packages/shared/src/ids.test.ts`; database lines are pgTAP in `supabase/tests/uuid_v7.sql`;
phone lines are vitest in the mobile feature folders.

## Shared maker (`uuidv7`)

- [x] Given any clock and random bytes, when an id is made, then it is a 36-character lowercase uuid whose version nibble is 7 and whose variant bits are 10
- [x] Given the clock reads 1766140200123 ms, when an id is made, then its first 48 bits are that number
- [x] Given two ids made at 1000 ms and 1001 ms, when they are compared as strings, then the later one sorts after
- [x] Given 1000 ids made in the same ms with real random bytes, when they are counted, then all 1000 are different
- [x] Given no random bytes are passed, when an id is made, then it uses `globalThis.crypto.getRandomValues`
- [x] Given no random bytes are passed and there is no global crypto, when an id is made, then it throws instead of using `Math.random`

## Shared check (`isUuidV7`)

- [x] Given an id from `uuidv7`, when it is checked, then the answer is true
- [x] Given a v4 uuid, an empty string or a uuid with variant bits 11, when it is checked, then the answer is false

## Database (`platform.uuid_v7()`)

- [x] Given the function, when it is called, then the result has version 7 and variant bits 10
- [x] Given the function, when it is called, then the time in its first 48 bits is within 1 second of `clock_timestamp()`
- [x] Given two calls 2 ms apart, when the results are compared, then the second sorts after the first
- [x] Given 1000 calls in one statement, when they are counted, then all 1000 are different
- [x] Given the roles `authenticated`, `service_role` and `jovi_api`, when execute rights are read, then each may call the function and `anon` may not

## Database defaults

- [x] Given the catalog, when every `id uuid` column with a default is read in the app schemas, then each default is `platform.uuid_v7()` and none is `gen_random_uuid()`
- [x] Given a new job type inserted with no id, when it is read back, then its id is a UUIDv7
- [x] Given a customer inserted with an old v4 id, when it is read back, then the id is unchanged
- [x] Given `files.attachments`, when its id column is read, then it still has no default

## Phone (offline create)

- [x] Given no saved draft, when the new job form opens, then the draft's job id is a UUIDv7
- [x] Given a saved draft with a v4 job id, when the new job form opens, then the draft keeps that id
- [x] Given a tech saves a job photo, when the save is queued, then its attachment id is a UUIDv7

## API

- [x] Given a createJob body whose id is a v4 uuid (a draft from before), when it is sent, then the job is created with that id

## Permissions

- No route and no permission change. Execute rights on `platform.uuid_v7()` are covered above;
  the function reads no table, so business A vs B does not apply

## Out of scope

- `files.attachments` and `identity.erased_members` (open PRs #403 and #475 change them): the
  first has no id default (the phone makes it, now UUIDv7), the second has no id column. A
  follow-up row re-checks them once both PRs merge
- The owner web's ids (`apps/web` new job id, setup business id) stay `crypto.randomUUID()`:
  the item names the API and the phone. Follow-up row
- Old ids: no row is changed. Idempotency keys, device id, session and Google session tokens,
  `login_attempts.try_id`, ids made inside function bodies
- Postgres 18's native `uuidv7()`: switch when Supabase ships it (same layout)
