# Acceptance: Accept takes the tech's time lock (B140)

Sources: `reference/v0-acceptance.md` F11 ("Assigning over an existing job shows an overlap
warning") and F2 ("When two techs accept in the same second, exactly one wins"), the B23 calendar
spec's overlap race decision (advisory lock on business + tech; two-connection test is B63's) and
the B23 AI review (accept gets the same lock). DB API lines are vitests in
`apps/api/src/modules/dispatch/adapters/http/dispatch.routes.db.test.ts` (`pnpm test:db`), each
caller on its own pool. "Held at the tech's lock" = a test transaction holds the tech's advisory
lock, calls start one by one and each is seen waiting before the next starts. No answer may be
500 or carry a deadlock (`40P01`).

## Accept against assign (two connections)

- [ ] Given Mike is offered job X at 16:30 for 60 min and the owner assigns him job Y at 17:00 without `allowOverlap`, when Mike's accept and the assign are held at Mike's lock with the accept first, then accept gets 200, assign gets 409 `tech_busy` with X in `details` (path `busyJobIds`), Y stays unassigned and no 500
- [ ] Given the same two calls held at Mike's lock, when the gate is let go, then both were seen waiting on the lock (accept takes Mike's lock)
- [ ] Given Mike is offered X and the owner assigns him overlapping Y, when both run at the same time in 20 rounds, then every answer is 200 or 409 `tech_busy`, and no 500
- [ ] Given the owner assigns Mike two overlapping jobs from two connections at once (`allowOverlap` false), when both are held at Mike's lock, then one gets 200 and the other 409 `tech_busy`, and no 500

## Database (pgTAP)

- [ ] Given Mike accepts an open offer, when the accept runs, then it holds Mike's tech lock (same key as assign) until commit
- [ ] Given an accept that answers `taken` or `not_found`, when it runs, then it takes no tech lock
- [ ] Given the owner assigns with or without `allowOverlap`, when it runs, then the answers are the same as before (calendar.sql stays green)

## Permissions

- Unchanged: B13 tests cover who may assign (`job.assign`) and accept (`job.accept`), and
  business A vs B (404). The new helper is granted to no one: called directly by `jovi_api`,
  `authenticated` or `anon`, the database refuses (pgTAP line)
- [ ] Given a person other than the dispatch functions, when they call `dispatch.lock_tech_time` directly, then the database refuses

## Out of scope

- Whether a tech accepting an offer that overlaps their own job is refused, warned or allowed
  (docs are silent; needs Edan). Stays allowed
- Send-offers overlap, suggest only free techs (V1), per-job length (B143)
