# Shape: Cheap reads (B179)

## Source

- Backlog B179 (Scale): ETag and 304 on rarely changing reads (job types, business details,
  team), app keeps them 5 min, gzip on JSON; never cache permissions or money
- `product/scale-1000.md` (approved by Edan, PR 238): row B179 "fewer calls and smaller
  answers for data that rarely changes"; shared rule "never cache permissions, memberships or
  money; a disabled tech is blocked at once (B117)"; target 75 requests/s at peak

## Scope

Three reads answer a weak `ETag`; a caller who sends it back in `If-None-Match` and whose data
did not change gets `304` with no body. The permission and business check runs on every call
before any 304, so a 304 never skips access. Every other `/v1` and `/auth` answer says
`Cache-Control: no-store`. JSON answers of 1 KiB or more are gzipped when the caller accepts it.
Job types (the only one of the three the apps read and never change) are held 5 minutes on the
phone and the web.

No new route. No database change.

## Contract change (no new route)

- `RouteContract` gets `revalidate?: "private, no-cache" | "no-store"` ("rarely changes: weak
  ETag, 304 on a match"; the value is the `Cache-Control` sent).
  Set on `listJobTypes`, `getBusinessDetails`, `listMembers` only
- OpenAPI: those three list header `If-None-Match` and answer `304` (no body); `pnpm contract`
  regenerates `apps/api/openapi.yaml`
- A contract check refuses `revalidate` on a non `get` route

## API

- `platform/http` `mountRoute`: for a `revalidate` route, after the handler, the access check and
  the contract parse, the ETag is `W/"<sha-256 of the JSON body, base64url>"`; equal to any value
  in `If-None-Match` (or `*`) -> 304, same `ETag`, no body. Headers: `ETag` and the
  `Cache-Control` the contract's `revalidate` value names. Job types: `private, no-cache` (store,
  but ask again each time). Team and business details: `no-store`, because they hold names,
  phones and an address a shared computer's browser would keep on disk after log out (security
  review, Edan's call on PR 435). With `no-store` the browser keeps no ETag and sends no
  `If-None-Match`, so the web app gets no 304 on these two; the ETag stays for clients that keep
  the tag themselves (a later phone client). Intended, no behavior change. Error answers: no ETag
- Every other answer under `/v1` and `/auth`: `Cache-Control: no-store`, no ETag
- Gzip: one middleware in `createApp` (Hono `compress`, gzip, threshold 1024 bytes) on `/v1/*`
  and `/auth/*`, outside the ETag step. Weak ETags because the bytes on the wire differ
- The DB is still read on each call: the win is bytes and parse time, not queries. A
  server-side cache would break "never cache memberships" and is out of scope

## App

- `@jovi/shared` constant `HELD_READ_MS = 5 * 60_000` ("rarely changing reads are held 5 min")
- Phone `features/new-job/hooks/use-job-types.ts`: `staleTime: HELD_READ_MS` (query options in
  a plain `.ts` function so it is unit tested, like `zone-read.ts`). The sign-out clear in
  `QueryProvider` already drops it for the next person
- Web `features/jobs` (drill chip) and `features/new-job` job type queries: same `staleTime`
- The web browser sends `If-None-Match` by itself (`no-cache` + `ETag`), so web reads of job
  types get 304s with no client code (team and business details are `no-store`, so the browser
  keeps no copy and sends no ETag). The phone's shared client does not keep ETags (below)

## Decisions (derived, no new product call)

- **Team is ETag only, never held 5 min in the app.** The members list is memberships (active
  or disabled) and percents, which scale-1000 says are never cached. A 304 is not a cache: the
  server checks access and reads the rows each time. So team gets the 304, not the 5 min hold
- **Business details are ETag only in the app too**: no app screen reads them yet
- `getBusinessTimeZone`, `getBusinessSplit` (money) and all ledger, balance and job reads stay
  `no-store`

## Out of scope

- The phone's shared API client keeping ETags and sending `If-None-Match` (React Native fetch
  has no HTTP cache on Android). Worth a later row if B180 shows these reads matter
- Server-side caches (memory or Redis); ETags from a row version instead of the body hash
- New screens for business details or job type editing
