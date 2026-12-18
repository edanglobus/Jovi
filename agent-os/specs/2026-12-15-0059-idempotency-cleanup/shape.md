# Shape: Idempotency key cleanup and two sends at once (B68)

## Scope

B16 made `platform.idempotency_keys`: a money route claims its `Idempotency-Key` in the same
transaction as the action (`platform/idempotency.ts`, `onceOnly`). A key answers for 24 hours,
then it is spent (`reused`); the B16 shape left "deleting old keys" to this item. Two things:

1. **Cleanup.** A database function deletes keys older than 24 hours, run by the first `pg_cron`
   job (ADR 0018). Old answers can hold a customer's details (ADR 0011), so they should not stay.
2. **Two sends of one key at once.** B16 says two sends wait for each other on the key's unique
   index, but pgTAP runs in one session and never saw it. Add DB API tests on two connection pools
   (B63 pattern) through `POST /v1/jobs/{jobId}/close`.

Mostly a migration and tests. If a race test shows a real bug (two closes, a 500, a deadlock),
the fix is in scope (new migration; never edit a merged one).

## Cleanup

- `platform.delete_old_idempotency_keys()` (no arguments, returns how many it deleted): one
  `delete ... where created_at < now() - interval '24 hours'`, every business. Safe to repeat
  (ADR 0018). Not `security definer`: the cron job runs as the owner. `revoke execute ... from
  public`, granted to no one (not `authenticated`, `anon` or `jovi_api`)
- The delete fires the existing audit trigger: one `platform.idempotency_keys.delete` row per key,
  `answer` logged as `"changed"` (personal, ADR 0011), no actor (system). No new column
- Job `delete-old-idempotency-keys`, every hour at minute 17 (`17 * * * *`), command
  `select platform.delete_old_idempotency_keys()`. Made in the migration with
  `cron.schedule(name, schedule, command)`, which replaces a job of the same name, so applying it
  twice keeps one job
- **pg_cron in tests**: CI and `scripts/db-test.sh` run plain Postgres, where `create extension
  pg_cron` fails (it must be in `shared_preload_libraries` and lives in one database, not our
  throwaway ones). So `scripts/db/supabase-stub.sql` makes a small `cron` schema like Supabase's:
  table `cron.job (jobid, jobname unique, schedule, command)` and `cron.schedule(text, text,
  text)` that upserts by name. The migration runs `create extension if not exists pg_cron` only
  when no `cron` schema exists yet (hosted and `supabase start` get the real one)
- First pg_cron job: after `db-migrate` reaches dev, check `cron.job` there (note in
  `supabase/AGENTS.md`)

## Two sends at once

- New `apps/api/src/modules/jobs/adapters/http/job-close.routes.db.test.ts` (`pnpm test:db`).
  Owner and tech each get their own pool; the two sends are the same tech on **two pools**
  (the app retried while the first send still runs)
- Gate: an admin transaction holds the job row, as in B63. The first send claims the key, then
  waits on the job row; the second waits on the key's unique index behind the first. The test
  waits until both are seen waiting (`pg_blocking_pids`, counted through the queue), then lets go.
  Under 1 s (API `lock_timeout` is 3 s)
- Rounds: the same pair 20 times with no gate
- Reuse: move B63's gate helpers (`waitingBehind`, `untilWaiting`, the in-order gate,
  `expectNoCrash`) from `dispatch.routes.db.test.ts` into `platform/testing` (exported from its
  `index.ts`), and the dispatch test imports them. Shared code moves down, never sideways

## Routes

No route added or changed. Uses `POST /v1/jobs/{jobId}/close` (B16) and the routes that bring a
job to `arrived`.

## Decisions

- No new product rule. Sources: backlog row B68 and the approved B16 shape (`specs/2026-12-14-0400-close-job`:
  "A key answers for 24 hours ... Deleting old keys is B68"), ADR 0018 (timer jobs in pg_cron,
  made in migrations, safe to repeat), ADR 0011 (personal data), `standards/api/http-contract.md`
  (money routes need `Idempotency-Key`), `standards/database/audit-and-delete.md` (hard delete
  only by a scheduled job), `reference/product-spec.md` F4/offline queue (one idempotency key per
  action)
- A deleted key is free again: the same key a day later is `new`. Already true by B16's design
  (keys are for retries within 24 h; the app makes a new key per action), and a late repeat of a
  close is refused by the job's status (409 `illegal_status_change`). Not a change to the 24 h rule
- Hourly, not daily: a key lives at most about 25 hours, and each run deletes a small batch
- Test through HTTP, as B63: it proves the user-facing answers and that no 500 leaks

## Files

- `supabase/migrations/<new>_idempotency_cleanup.sql`: pg_cron enable, the function, the job
- `scripts/db/supabase-stub.sql`: the `cron` stub
- `supabase/tests/idempotency_cleanup.sql` (new pgTAP)
- `apps/api/src/modules/jobs/adapters/http/job-close.routes.db.test.ts` (new)
- `apps/api/src/platform/testing/` (gate helpers moved here), `dispatch.routes.db.test.ts` (imports them)
- `supabase/AGENTS.md` (Timers: first pg_cron job, the stub)
