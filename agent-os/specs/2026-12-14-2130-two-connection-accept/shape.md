# Shape: Two accepts at once give one winner (B63)

## Scope

B13 made accept first-wins in one `UPDATE ... WHERE status = 'offered'`, and every dispatch
function locks the job row first, then its offers (`jobs.dispatch_view`, learnings 2026-12-14).
pgTAP runs in one session, so it never sees two callers at once; B13 checked the lock order by
hand only. This item adds DB-backed API tests (`*.db.test.ts`, `pnpm test:db`, B49 harness)
that run the real routes on **two connection pools at once** and prove one winner and no
deadlock (`40P01`, which the API answers as 500).

Mostly tests. If a test shows a real bug (two winners, a deadlock, a 500), the fix is in scope,
in the dispatch module (a new migration that replaces the dispatch function; never edit a merged
migration).

## How the tests run

- `startTestDb()`, then `openDb()` twice: two pools, so the two calls are two Postgres sessions.
  Two apps, `db.app({ db: poolA })` and `db.app({ db: poolB })`, one per caller
- Owner, techs, job and offers are made through the routes or by `db.admin` inserts, as the
  B49 tests do
- **Gate**, so the race is real and not luck: an admin transaction holds the job row
  (`select ... for update`), both calls start, the test waits until `pg_stat_activity` shows both
  waiting on a lock, then commits. Keep the gate under 1 s: the API's `lock_timeout` is 3 s, and
  a longer gate answers 503 `database_busy`, which is not what we test
- **Rounds**: the same race 20 times with no gate (both calls started together), to catch an
  order the gate does not force
- A deadlock or any other error shows as a 500 answer: every answer must be 200 or 409

## Routes

No route added or changed. Uses `POST /v1/jobs/{jobId}/offers`, `/assign`, `/accept` (B13).

## Files

- `apps/api/src/modules/dispatch/adapters/http/dispatch.routes.db.test.ts` (new)
- Only if a bug shows: a new migration in `supabase/migrations/` replacing the dispatch
  function, and a pgTAP line in `supabase/tests/offer_accept.sql` if one can show it

## Decisions

- Test through HTTP, not the repo: it proves the user-facing answers (`job_taken`,
  `job_not_open`) and that no 500 leaks, on top of "no 40P01"
- No new product rule: every line traces to `reference/v0-acceptance.md` F2 and
  `reference/product-spec.md` F2 (first to accept wins; direct assign)
