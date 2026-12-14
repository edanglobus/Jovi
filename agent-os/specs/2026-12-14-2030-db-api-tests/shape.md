# test(api): db-backed api tests as jovi_api [b49]

Backlog B49 (Security, needs B07). Asked for by the B07 reviews (ADR 0014: "A DB-backed API test
harness is a later chore") and left out of scope by B07, B58 (`db-permission-403`), B60
(`record-checks`), B51 (`db-call-limits`) and the business-create limit, which all wait on it.
B63 and B68 build on it for two-connection race tests, so the harness is a reusable helper.

## What

- **Helper** `apps/api/src/platform/testing/` (door `index.ts`, test-only, never imported by
  `src/` production code): `startTestDb()` gives
  - a throwaway database `jovi_api_test_<random>`: Supabase stub, then every migration in file
    order (`scripts/db/supabase-stub.sql`, `supabase/migrations/*.sql`), same as `db-test.sh`
  - a throwaway login role `jovi_api_login_<random>`: `login noinherit nosuperuser nocreatedb
    nocreaterole nobypassrls`, member of `jovi_api` only, random password. That is the "login copy"
    of prod's `jovi_api`: before `set local role jovi_api` it can do nothing, after it has exactly
    prod's grants. `jovi_api` itself stays `nologin` (roles are per cluster; runs in parallel
    must not change a shared role)
  - `openDb(max?)`: a real `createPostgresDb(loginUrl, max)`; call twice for two connections
    (B63, B68)
  - `app(deps?)`: `createApp` with that db, a fake logger and reporter, and a `verifyToken` that
    maps a test token to a `Caller`
  - `signUp(phone)`: adds an `auth.users` row as admin and gives the user id
  - `tokenFor(userId)`: runs the real `identity.custom_access_token_hook` and reads its
    `businesses` claim with `readBusinessesClaim`, so the caller is what Supabase would sign,
    not hand-made. A token made before a change stays stale on purpose (B58 case)
  - `admin`: a superuser connection for setup and checks only, never handed to the app
  - `stop()`: closes every pool, drops the database and the login role (also on failure)
- **Where tests live**: next to their code as `*.db.test.ts`
- **How they run, without breaking `pnpm verify`**: a separate command. `apps/api/vitest.config.ts`
  excludes `**/*.db.test.ts` (and `src/platform/testing/**` from coverage, as it only runs there);
  a new `apps/api/vitest.db.config.ts` runs only `*.db.test.ts`, files one at a time, no coverage.
  Scripts `test:db` in `@jovi/api` and in the root. `pnpm verify` and `verify:changed` do not run
  it, so machines and CI jobs without Postgres stay green with no skipped tests. CI's `db` job
  (which already starts Postgres with pgTAP for `scripts/db-test.sh`) gets Node, pnpm, install,
  then `pnpm test:db`
- **No silent skip**: `test:db` needs `TEST_DATABASE_URL` (a superuser url, e.g.
  `postgres:///postgres?host=/var/run/postgresql`). Missing or unreachable: it fails with a message
  that names the variable. Never skips, never passes empty
- **Connection**: admin over the url given; the login role over TCP `127.0.0.1` with its password
  (default `pg_hba` is `peer` on the socket, scram on TCP; same on CI and locally)
- **First tests** (prove the harness, and close the "real database" lines others left out):
  create business (B07), customer lookup across businesses and with a stale token (B58), the login
  role's own rights

## Decisions

- Separate command over skip-when-no-env: a skipped test looks green; a command that is not run is
  honest, and CI runs it where Postgres exists
- Copy role over `alter role jovi_api login`: no cluster-wide change, parallel runs safe, and it
  proves the API works with the grants `jovi_api` has, not the url's bigger role
- Migrations run from Node (same files, same order) so a vitest file needs no shell step; the
  migration list and stub path are shared with `db-test.sh` by reading the same folders
- The harness reads `TEST_DATABASE_URL` itself (test code; `platform/config.ts` stays the only
  place production reads env)

## Routes

None added or changed. No tables changed.
