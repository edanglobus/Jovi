# Acceptance: Two accepts at once give one winner (B63)

Sources: `reference/v0-acceptance.md` F2 ("When two techs accept in the same second, exactly one
wins; the other gets 'Job taken'"; "Direct assign gives the job to the tech with no accept
step"), `reference/product-spec.md` F2 (first to accept wins, `UPDATE ... WHERE
status='offered'`). Each line is one vitest in
`apps/api/src/modules/dispatch/adapters/http/dispatch.routes.db.test.ts` (`pnpm test:db`), with
each caller on its own connection pool.

## Two accepts

- [ ] Given a job offered to two techs and both accepts held at the job row, when the row is let go, then one tech gets 200 with the job and the other gets 409 `job_taken`, and neither gets 500
- [ ] Given that race, when it is over, then the job is `accepted` with the winner as its tech, the winner's offer is accepted and the other offer is taken
- [ ] Given a job offered to two techs, when both accept at the same time in 20 rounds, then every round has exactly one 200 and one 409 `job_taken`, and no 500

## Assign against accept

- [ ] Given a job offered to tech A, when the owner assigns it to tech B while A accepts, both held at the job row, then exactly one wins: assign 200 and accept 409 `job_taken`, or accept 200 and assign 409 `job_not_open`; no 500
- [ ] Given that race, when it is over, then the job's tech is the winner and no offer of the job is left open
- [ ] Given a job offered to tech A, when the owner assigns it to tech B and A accepts at the same time in 20 rounds, then every round has exactly one winner and no 500

## Permissions

- Unchanged: B13 tests cover who may send, assign and accept. These tests use only callers who may

## Out of scope

- Send to one more tech, decline or cancel racing an accept (B108, B115 own those flows)
- Two assigns of one tech to overlapping jobs (the calendar advisory lock, B12 calendar)
- Accept checking the tech's other jobs at that time (not a V0 rule)
- Load tests or more than two callers
