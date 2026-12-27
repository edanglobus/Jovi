# Errors

Code: `apps/api/src/platform/errors.ts`, `platform/http/errors.ts`, `@jovi/shared` (`Result`,
`apiErrorSchema`, `parseApiError`).

## Two kinds of failure

| Kind                                             | Example            | How                                                                              |
| ------------------------------------------------ | ------------------ | -------------------------------------------------------------------------------- |
| Expected (business rule, bad input, not allowed) | job already closed | Return `Result` in rules and services; throw `AppError` (4xx) at the route edge  |
| Unexpected (bug, DB down, vendor down)           | DB timeout         | Let it throw. The error handler logs it, reports it, returns a hidden 500 or 503 |

- Pure rules return `Result`: `err("job_already_closed")`. They never throw for expected cases
- Routes turn a failed `Result` into an `AppError`: `throw conflict("job_already_closed", "...")`
- Throw only `Error` subclasses (Biome `useThrowOnlyError`), always with a message
  (`useErrorMessage`)
- Wrap a low-level error with context and keep it as `cause`:
  `throw new AppError({ kind: "unavailable", code: "sms_unavailable", message, cause })`
- A vendor error that may hold personal data (a phone): catch it where it happens, log and report
  a constant with the request logger and `{ requestId, route }`, return `err(code)`; the route
  throws `AppError({ ..., reported: true })`. `reported` with a `cause` throws (the cause would
  go unlogged). The handler writes one constant warn line (`reported error`, code, route) and
  answers the hidden 5xx with no second error log or report

## Codes and HTTP

- Codes are snake_case, stable, and documented next to the function that returns them. The app
  switches on codes, never on messages
- Kinds map to status: validation 400, unauthorized 401, forbidden 403, not_found 404,
  conflict 409, too_large 413, rate_limited 429, unavailable 503, internal 500. `/v1` bodies
  over 256 KiB answer 413 `body_too_large` before auth (`platform/http/body-limit.ts`)
- Database errors are mapped once, in `platform/db` (`mapDbError`), for the real and the fake
  database: 42501 (live rights said no, token is stale) answers 403 `permission_denied`, 57014 and
  55P03 (too slow) 503 `database_busy` (nothing was saved), a lost connection (`isConnectionLost`) 503
  `internal_error` (B844: a write may be saved, so never try it again without its key or say "nothing changed"). Other
  codes stay unexpected until a spec maps them there. A business the caller is not in answers
  404 from `assertCan` before the database is called, so a definer function may raise
  `insufficient_privilege` for a missing action in a business; for a record the caller may not
  know exists it returns `not_found`
- `JV409` (B661) is a refusal of our own, raised by a trigger, with the code of the 409 as its detail: for a wall no door
  may forget. `mapDbError` knows each code by name; a new one is added there and in the contract. A door that can say no
  itself answers an outcome instead
- Turning a 42501 into a 404 (`notMemberIsNotFound`) keeps the database error as `cause`. The
  `expected error` log line then has its code as `causeCode`: a broken grant is 42501 too.
  Only a code-shaped value is logged (`42501`, `ECONNRESET`), so no phone, email or sentence
- A tech asking for another tech's job gets 404, not 403 (don't reveal it exists)
- Every error body: `{ error: { code, message, requestId, details? } }` (`apiErrorSchema`)
- 4xx messages are short, plain and safe to show. 5xx always say "Something went wrong"; the
  real reason is only in logs and Sentry

## Never

- Swallow an error: no empty `catch` (Biome `noEmptyBlockStatements`). If you catch, you handle
  it (retry, fallback, map to a code) and log it, or you rethrow
- Leave a promise floating (Biome `noFloatingPromises`, `noMisusedPromises`). Await it or
  handle `.catch`
- Leak stack traces, SQL, vendor errors or personal data to the client
- Catch just to log and rethrow at every layer. Log once, at the edge (error handler)

## Retries and vendors

- Retry only idempotent calls, with backoff and a cap (3). Queue jobs retry via the queue
- Vendor adapters map vendor errors to our codes. Business code never sees a vendor error type
- Listeners must be idempotent so a retry can't double a ledger entry

## App (mobile)

- The root `ErrorBoundary` in `src/app/_layout.tsx` catches render crashes: friendly screen,
  "Try again", and `useCrashReport` sends it to Sentry
- API calls parse failures with `parseApiError`. For 4xx the app shows the i18n text for the
  `code` (`constants-and-text.md`), falling back to `message` for an unknown code. For 5xx it
  shows a generic message and the `requestId`
- Offline is not an error: queue the action and show it as pending (F15)
- Every screen has an error state with a retry action
