# Acceptance: Database permission errors answer 403 (B58)

Sources: `reference/product-spec.md` 8.6 (deny by default, checks by the record's business,
ADR 0010) and the B09 review: a token can hold an action the person lost a moment ago. The API
lets the call through, the database checks live rights and raises 42501
(`insufficient_privilege`). Today that answers 500 and pages us; it is the caller's fault, so it
must answer 403 `permission_denied` like the API's own check. Unit lines become vitest in
`apps/api/src/platform/db.test.ts`; the route line in the customers route test.

## Mapper (`platform/db`)

- [ ] Given a Postgres error with code 42501, when the mapper sees it, then it gives 403 permission_denied with the API's own message and keeps the Postgres error as the cause
- [ ] Given a Postgres error with another code, when the mapper sees it, then it gives the same error back
- [ ] Given a plain error that has code 42501 but is not a Postgres error, when the mapper sees it, then it gives the same error back
- [ ] Given an AppError, when the mapper sees it, then it gives the same error back
- [ ] Given the fake database, when a query fails with 42501, then the caller gets the mapped 403, like the real database

## Route

- [ ] Given a caller whose token still lists customer.view, when the database refuses the lookup with 42501, then they get 403 permission_denied and the answer does not show the database's message

## Permissions

- [ ] Given a caller without customer.view in the token, when they look up a customer, then they get 403 and the database is not called (unchanged, covered by the customers route test)

## Out of scope

- Other Postgres codes (23505 unique clash is B51; timeouts are B51)
- Telling a missing grant (our bug) apart from a stale token: both answer 403 and are logged as
  `expected error` with code `permission_denied`
- A real-database API test (B49)
