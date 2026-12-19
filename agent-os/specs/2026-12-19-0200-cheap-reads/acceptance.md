# Acceptance: Cheap reads (B179)

Each line becomes one test with the same words. Tests are written before code.

## ETag and 304 (API)

- [x] Given an owner, when they read job types, then the answer is 200 with a weak `ETag` and `Cache-Control: private, no-cache`
- [x] Given an owner who read job types, when they read again with that `ETag` in `If-None-Match` and nothing changed, then the answer is 304 with the same `ETag` and no body
- [x] Given an owner who read job types, when a job type changes and they read again with the old `ETag`, then the answer is 200 with the new list and a new `ETag`
- [x] Given an owner who read business details, when they read again with that `ETag`, then the answer is `Cache-Control: no-store` and 304; after the details change it is 200 with a new `ETag`
- [x] Given an owner who read the team, when they read again with that `ETag`, then the answer is `Cache-Control: no-store` and 304; after a tech is turned off it is 200 with a new `ETag`
- [x] Given an `If-None-Match` that does not match (another ETag, or junk), when a caller reads, then the answer is 200 with the full body
- [x] Given a revalidate route with people's details (`no-store`), when it is read and read again with its ETag, then it has `Cache-Control: no-store` with a weak ETag, then 304
- [x] Given `If-None-Match: *`, when a caller reads one of the three, then the answer is 304
- [x] Given a read that fails (404, 403), when it is answered, then it has no `ETag` and is never 304

## Never cache permissions or money

- [x] Given a money read (balances), when it is answered, then it has `Cache-Control: no-store` and no `ETag`, and an `If-None-Match` still gets 200
- [x] Given a read not marked `revalidate` (business split, board), when it is answered, then it has `Cache-Control: no-store` and no `ETag`
- [x] Given an `/auth` answer, when it is sent, then it has `Cache-Control: no-store`
- [x] Given the contract, when routes are listed, then only `listJobTypes` (`private, no-cache`), `getBusinessDetails` and `listMembers` (`no-store`) are `revalidate`, and a non `get` route marked `revalidate` is refused
- [x] Given the OpenAPI document, when it is built, then exactly those three list `If-None-Match` and a 304 answer

## Gzip

- [x] Given `Accept-Encoding: gzip` and a JSON answer of 1 KiB or more, when it is sent, then it has `Content-Encoding: gzip` and unzips to the same JSON
- [x] Given no `Accept-Encoding`, when a JSON answer is sent, then it is not compressed
- [x] Given a JSON answer under 1 KiB, when it is sent, then it is not compressed
- [x] Given a gzipped read of job types, when the caller sends its `ETag` back, then the answer is 304 (the ETag does not depend on gzip)

## App keeps job types 5 minutes

- [x] Given the phone read job types less than 5 minutes ago, when New job opens again, then the held list is shown and no call is made
- [x] Given the phone read job types 5 minutes ago or more, when New job opens again, then they are read again
- [x] Given the web read job types less than 5 minutes ago, when the new job drawer opens again, then no call is made
- [x] Given the web team page, when it opens again, then members are read again (memberships are never held)

## Permissions

- [x] Given a tech turned off after reading job types, when they send the old `ETag`, then they are refused as without it (never 304)
- [x] Given a member of business B, when they read business A's job types with an `ETag` from A, then they get 404 (never 304)
- [x] Given a tech (no `team.manage`), when they read the team with an owner's `ETag`, then they get the same refusal as without it
- [x] Given a tech (no `business.manage`), when they read business details with an owner's `ETag`, then they get the same refusal as without it

## Out of scope

- The phone's API client sending `If-None-Match` (no HTTP cache in React Native on Android)
- Server-side caches; ETags from a row version
- Holding team, business details, money or permission reads in the app
