# Shape: Editing a taken job's time moves its reminder and checks overlap (B204)

B85 (`jobs.edit_job`) lets the owner change `scheduled_at` and the job type of a taken job, but
left out (B23 rules): the reminder and the overlap check. Today:

- The sweep `messaging.remind_scheduled_jobs` reads `scheduled_at` live, so a reminder not yet
  sent already follows the new time. But the unique index `notifications_one_reminder`
  `(job_id, user_id) where category = 'job_reminder'` and the sweep's `not exists` allow one
  reminder per job and tech ever: a job moved after its reminder never reminds again
- `jobs.edit_job` never calls `jobs.tech_busy_job_ids`, so a move can double book the tech with
  no warning, while assign and reassign answer `tech_busy`

## Route (changed, no new route)

| Method | Path               | Access       | Errors                                                                                      |
| ------ | ------------------ | ------------ | ------------------------------------------------------------------------------------------- |
| PATCH  | `/v1/jobs/{jobId}` | `job.create` | 400 `validation_failed`, 403, 404 `not_found`, 409 `illegal_status_change`, 409 `tech_busy` |

- **Contract** `editJob` (`packages/shared/src/contract/jobs.ts`, already served): body gains
  `allowOverlap` (boolean, default false, "Send true after the owner saw the overlap warning",
  same words as assign). It is not in `jobEditFields`, so a body with only it is still 400. New
  error 409 `tech_busy`, details path `busyJobIds` (same as assign and reassign). Written in the
  spec phase with `pnpm contract`; the existing contract test's error list is updated in the
  same commit so the branch stays green
- **Use case** `edit-job.ts`: passes `allowOverlap` to the repo; outcome `tech_busy` answers
  `{ code: "tech_busy", busyJobIds }`. Route maps it like `dispatch.routes.ts` does

## Database

Migration `supabase/migrations/20261219140000_edit_time_reminder.sql` (after every version on
`pre-develop` and in open PRs #403 and #438):

- **Reminder keyed on the time**: `messaging.notifications` gains `remind_for timestamptz`
  (null), check `(category = 'job_reminder') = (remind_for is not null)` added after a
  backfill: each existing `job_reminder` row gets its job's start, `coalesce(scheduled_at, job
  created_at)` (the notification's own `created_at` only when the job row is gone). Drop `notifications_one_reminder`; new unique index
  `(job_id, user_id, remind_for) where category = 'job_reminder'`. The sweep writes the row with
  `remind_for = j.scheduled_at` in one insert (same settings check as `messaging.record`,
  `on conflict do nothing`) and its `not exists` matches `n.remind_for = j.scheduled_at`. The
  notification answers stay as they are (no new field)
- **Overlap on edit**: `jobs.edit_job` gets a 4th argument `allow_overlap boolean default
  false` (drop and create; grant to `jovi_api` only; `business_isolation.sql` definer list
  updated for the new signature). After the "nothing changed" check and before the update:
  when the job is `accepted`, `on_the_way` or `arrived` with a `tech_id`, and `scheduled_at` or
  `job_type_id` changes, call `dispatch.lock_tech_time(business, tech)`, then (unless
  `allow_overlap`) check the wanted window; busy answers
  `{outcome: tech_busy, busy_job_ids}` and writes nothing
- **One overlap rule**: new `jobs.tech_busy_job_ids_at(business, tech, job, starts, minutes)`
  holds the rule; `jobs.tech_busy_job_ids(business, tech, job)` becomes a wrapper on it (same
  signature, same answers; `calendar.sql` stays green). Not a definer, granted to no one
- **Lock order** (learnings 2026-12-14 [db]): edit = job row (`for update`) -> tech lock, the
  same as assign; accept = job row -> offer row -> tech lock. No circle
- Tables: `messaging.notifications` (new column, check, index swap), `jobs.jobs` (rows only)

## Decisions (autopilot, small and reversible)

- **Overlap on edit is a warning, like assign**: 409 `tech_busy` until `allowOverlap`. The
  docs say "overlap warning" for the owner, and B23, B109 and B137 built that warning as this
  409 plus "anyway". Accept stays allowed (B140, not an owner action)
- **A job type change counts as a time change** for the overlap check: it changes the length,
  so the window. Other fields never check
- **Remind again on a move, keyed on the time**, not by deleting the sent reminder: the tech's
  list keeps its history, a retry or two sweeps still remind once per time, and a move back to
  an already reminded time does not remind twice. A small move inside the 30 minutes can give a
  second reminder for the new time; that is the point (the time changed)
- **Backfill with the job's current time**, so the migration never sends a second reminder for a
  job that was not moved since
