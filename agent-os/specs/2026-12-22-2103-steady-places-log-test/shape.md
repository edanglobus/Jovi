# Shape: Steady business places log test (B414)

## Scope

One test in `apps/api/src/modules/identity/adapters/http/business-places.routes.test.ts` fails now
and then. Test code only: no product behavior, route or text change.

## Cause

The test refuses `403` (the vendor's status) anywhere in the log line. The line also holds
`requestId`, a random UUID, and some UUIDs hold "403".

## Decisions

- The search in this test sends its own request id with "403" in it, so the bad case runs every time
- `requestId` must be exactly that id. Every other part of the line is still checked for the typed
  text, the vendor body, the key and `403`
- The other checks in identity stay. They look for long values, or at an answer with no random id.
  A 6 digit code inside a UUID is about a one in a million chance

## Out of scope

The same mistake in other modules: a short number refused in an error answer that holds a random
`requestId`. For a later item, all in `apps/api/src/modules`:

- `jobs/adapters/http/free-techs.routes.test.ts`: `1852`, `9500` (two tests)
- `jobs/adapters/http/calendar.routes.test.ts`: `9500`, `12000` (two tests)
- `jobs/adapters/http/job-work.routes.test.ts`: `1042`
- `customers/adapters/http/customers.routes.test.ts`: `18000`
