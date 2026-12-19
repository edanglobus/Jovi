# Shape: Accept takes the tech's time lock (B140)

## Scope

B23 made `dispatch.assign_job` take an advisory lock on business + tech before its overlap
check, so two assigns to one tech run one after the other. `dispatch.accept_offer` does not take
it. So the owner can assign Mike a 17:00 job while Mike accepts an offer for 16:30 in the same
moment: the assign's check runs before the accept commits, sees nothing, and Mike is double
booked with no overlap warning (v0-acceptance F11: "Assigning over an existing job shows an
overlap warning"). The B23 AI review asked for the same lock on accept, with B63's
two-connection test.

This item: accept takes the same lock, and DB-backed tests on two connections prove an assign
waiting behind an accept sees the accepted job (409 `tech_busy`), with no deadlock and no 500.

## Routes

No route added or changed. `POST /v1/jobs/{jobId}/accept` keeps its answers (200, 404
`not_found`, 409 `job_taken`). `POST /v1/jobs/{jobId}/assign` is unchanged. No contract change.

## Database

New migration `supabase/migrations/20261215081000_accept_tech_lock.sql` (never edit a merged one):

- `dispatch.lock_tech_time(business uuid, tech uuid)`: takes
  `pg_advisory_xact_lock(hashtextextended('jobs.tech_time:' || business || ':' || tech, 0))`,
  the same key B23 uses, so both functions share one lock. Not granted to anyone (called only
  inside the definer functions)
- `dispatch.assign_job` (same signature, `create or replace`): calls the helper instead of the
  inline lock. Behavior unchanged; `supabase/tests/calendar.sql`'s lock check stays green
- `dispatch.accept_offer` (same signature, `create or replace`, body of `20261214142000`): when
  the offer is still open (`mine.answer is null`), take the lock for `auth.uid()` after
  `my_offer` (job row, then own offer row) and before `jobs.give_to`. Idempotent re-accept and
  refused accepts take no lock
- **Lock order** (learnings 2026-12-14 [db], job row first): accept = job row -> offer row ->
  tech lock; assign = job row -> tech lock -> offers. Accept of job X and assign of job Y to one
  tech never wait in a circle; on one job the job row already orders them (B63)
- No `jobs` schema change (B160 owns modules/jobs): `jobs.tech_busy_job_ids`, `dispatch_view`
  and `give_to` are called, not changed

## Tests

- DB API (`dispatch.routes.db.test.ts`, `pnpm test:db`, B63 harness): two pools, owner on one,
  tech on the other. **Gate** = an admin transaction holds the tech's advisory lock (same key);
  start accept, see it waiting on an advisory lock in `pg_stat_activity`, start assign, see it
  waiting, let go. Postgres hands the lock out in queue order, so accept goes first. Before the
  fix accept never waits on the gate, so the test is red
- **Rounds**: accept X and assign Y (overlapping, `allowOverlap` false) at once, 20 times, no gate
- pgTAP `supabase/tests/accept_tech_lock.sql`: accept holds the tech's lock until commit (same
  `pg_locks` check as `calendar.sql`); a refused accept does not

## Decisions (autopilot, small and reversible)

- One shared helper in the dispatch schema, not a second inline copy of the key, so assign and
  accept can never drift apart
- The lock key text stays `jobs.tech_time:` (B23's), so nothing already merged changes meaning

## Out of scope (needs Edan)

- **Should accept itself check overlap?** The docs say only "Assigning over an existing job
  shows an overlap warning" (v0-acceptance F11, product-spec F11, owner's dialog). Nothing says
  whether a tech accepting an offer that overlaps a job they already hold is refused, warned
  ("You have a job then. Accept anyway?") or allowed. B63 wrote "not a V0 rule". Today it is
  allowed, and stays allowed here. If Edan picks refuse or warn, a follow-up adds the check
  (and a contract change: 409 `tech_busy` + `allowOverlap` on accept)
- So: when the assign holds the lock first and the tech's overlapping accept waits behind it,
  the accept still wins (no rule to refuse it). This spec tests only that the lock orders them
- Send-offers checking overlap, "suggest only free techs" (V1), per-job length (B143)
