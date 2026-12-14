# Acceptance: DB call limits and clashes (B51)

Database lines become pgTAP in `supabase/tests/owner_onboarding.sql`; API lines become vitest in
`apps/api/src/platform/db.test.ts`, the identity module and `packages/shared/src/contract/`.

## Limits

- [x] Given a caller's call, when it starts, then the first statement sets `statement_timeout` and `lock_timeout` for that transaction only
- [x] Given Postgres cancels a statement for time (57014), when the mapper sees it, then it gives 503 `database_busy` and keeps the Postgres error as the cause
- [x] Given Postgres gives up waiting for a lock (55P03), when the mapper sees it, then it gives 503 `database_busy`
- [x] Given the fake database, when a query fails with 57014, then the caller gets the mapped 503, like the real database

## Phone clash

- [x] Given another live person already has the caller's verified phone, when the caller creates a business, then the answer is outcome `phone_taken` and nothing is saved
- [x] Given the database answers `phone_taken`, when the business is posted, then the answer is 409 `phone_taken` and no trade pack is loaded
- [x] Given the contract, when its errors are read, then `createBusiness` lists 409 `phone_taken`

## Out of scope

- A test of two people racing for one phone (the `unique_violation` handler; needs two connections, B49)
- Per-route or per-key timeouts; pool size changes
- The app text for these errors (screen work)
