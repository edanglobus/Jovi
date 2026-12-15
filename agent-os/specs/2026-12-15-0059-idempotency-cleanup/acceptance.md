# Acceptance: Idempotency key cleanup and two sends at once (B68)

Sources: backlog B68; B16 shape (`specs/2026-12-14-0400-close-job`, idempotency keys: a key
answers 24 hours, two sends wait on the unique index, deleting old keys is B68); ADR 0018; ADR
0011; `standards/api/http-contract.md`; `standards/database/audit-and-delete.md`.
"Cleanup" lines are pgTAP in `supabase/tests/idempotency_cleanup.sql`. "Two sends" lines are
vitest in `apps/api/src/modules/jobs/adapters/http/job-close.routes.db.test.ts` (`pnpm test:db`),
each send on its own connection pool, no answer 500 or carrying `40P01`.

## Cleanup

- [ ] Given keys in business A and B claimed 25 hours ago and 23 hours ago, when `platform.delete_old_idempotency_keys()` runs, then the 25-hour keys are gone, the 23-hour keys stay, and it answers 2
- [ ] Given the cleanup just ran, when it runs again, then it deletes nothing, answers 0 and does not fail
- [ ] Given an old key is deleted, when the audit log is read, then it has one `platform.idempotency_keys.delete` row for it with `answer` logged as `"changed"` and no actor
- [ ] Given an old key was deleted, when the same caller claims the same key again, then the answer is new
- [ ] Given the migrations ran, when `cron.job` is read, then exactly one job `delete-old-idempotency-keys` runs `select platform.delete_old_idempotency_keys()` on schedule `17 * * * *`

## Two sends of one key

- [ ] Given an arrived job and two closes with the same key and body held at the job row, when the row is let go, then both get 200 with the same answer, the job is closed once, it has one ledger move and the key has one row
- [ ] Given an arrived job, when two closes with the same key and body start at the same time in 20 rounds (a new job and key each round), then every round gives two 200 with the same answer, one close and one ledger move, and no 500
- [ ] Given an arrived job and two closes with the same key but other amounts held at the job row, when the row is let go, then the first gets 200 and the second gets 409 `idempotency_key_reused`, and the job keeps the first amount

## Permissions

- [ ] Given a signed-in user, anon or the API role `jovi_api`, when they run `platform.delete_old_idempotency_keys()`, then it is refused (42501)
- Unchanged: B16 tests cover who may close and that keys are per business and caller

## Out of scope

- Race tests for the other idempotent routes (`correct-amount`, `POST /v1/settlements`): they use the same `onceOnly` and key row
- Moving the offer alert and reminder timers to pg_cron (B93), and other timers (B23, B72)
- A first send that fails while the second waits (B16 tests: a failed action keeps no key)
- Changing the 24-hour key life, or a per-business setting
