# Acceptance: DB-backed API tests as jovi_api (B49)

Sources: `reference/product-spec.md` 8.6 (the API uses a limited DB user; RLS matches the
business; deny by default), ADR 0014, and the B07 / B58 / B60 reviews that asked for a real
database under the API. Harness lines become vitest in
`apps/api/src/platform/testing/test-db.db.test.ts`; route lines in the module's `*.db.test.ts`.

## Running

- [ ] Given no `TEST_DATABASE_URL`, when `pnpm test:db` runs, then it fails with a message that names `TEST_DATABASE_URL`
- [ ] Given `pnpm verify` on a machine with no Postgres, when it runs, then no `*.db.test.ts` runs and nothing is skipped
- [ ] Given CI, when the `db` job runs, then it runs `pnpm test:db` after `scripts/db-test.sh`

## Harness

- [ ] Given a test database is started, when it is ready, then every migration in `supabase/migrations` is applied in file order
- [ ] Given two test databases started at once, when each adds a user, then neither sees the other's user
- [ ] Given a test database is stopped, when the cluster is checked, then its database and its login role are gone
- [ ] Given a test fails, when the file ends, then its database and login role are still dropped
- [ ] Given the login role, when its attributes are read, then it can log in, is not superuser, cannot create roles or databases, does not bypass RLS, does not inherit, and is a member of `jovi_api` only
- [ ] Given `jovi_api` before and after a run, when its attributes are read, then it is still `nologin`
- [ ] Given `openDb()` twice, when each runs `select pg_backend_pid()` inside `asCaller`, then the pids differ (two connections)

## Routes against the real database

- [ ] Given a signed-up person in no business, when they create a business through the API, then they get 201, and the database holds the business, their owner membership and the trade pack job types
- [ ] Given that create, when the audit log is read, then its row names the person (auth.uid() came through `asCaller`)
- [ ] Given the person's token taken after the create, when it is read, then it lists the business with the owner's actions

## Permissions

- [ ] Given owner A and owner B, when B looks up a customer phone in A's business, then B gets 404 not_found and nothing of A shows
- [ ] Given owner A's token taken while A's membership was active, when the membership is turned off and A looks up a customer in that business, then A gets 403 permission_denied and the answer does not show the database's message
- [ ] Given the login role after `set role jovi_api`, when it inserts into `jobs.jobs` or reads `auth.users` directly, then Postgres refuses with 42501

## Out of scope

- Two-connection races (B63 accepts, B68 idempotency keys, two creates at once, phone race): they
  build on `openDb()` here
- A sweep of every route against the database (later, one module at a time)
- Supabase Auth itself (real JWTs, the JWKS); tokens come from the real hook, the verifier is a fake
- Running on hosted databases; Docker
