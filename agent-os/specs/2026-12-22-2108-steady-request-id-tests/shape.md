# Shape: Steady request id tests (B418)

## Scope

Six tests in four files fail now and then. Test code only: no product behavior, route or text
change. All in `apps/api/src/modules`:

- `jobs/adapters/http/free-techs.routes.test.ts`: `1852`, `9500` (two tests)
- `jobs/adapters/http/calendar.routes.test.ts`: `12000`, `9500` (two tests)
- `jobs/adapters/http/job-work.routes.test.ts`: `1042`
- `customers/adapters/http/customers.routes.test.ts`: `18000`

## Cause

Each test refuses a short number anywhere in an error answer. The answer also holds `requestId`, a
random UUID, and some UUIDs hold that number. Same mistake as B414.

## Decisions

- Each file sends its own request id that holds its numbers, so the bad case runs every time
- Four files need the same check, so one helper, `errorTextWithoutId` in
  `apps/api/src/platform/testing`: it throws unless `requestId` is exactly the id sent, and gives
  back the rest of the answer. The tests refuse the same words and numbers in it as before
- The rule is added to `standards/testing/test-types.md`, as this came up twice

## Out of scope

- Refused values that no UUID can hold (names, phones with `+`, field names)
