# Shape: Job statuses (B14)

## Scope

F3: the person doing a job moves it along: accepted, on the way, arrived. The database allows
only the legal order and rejects any other jump. Every status change of a job is saved as a
`job_events` row with time, user and, when the phone sends it, the GPS point of that moment. A
job on the way for more than 60 minutes is stuck.

## Routes

| Method | Path                      | Access              | Errors                                                                                         |
| ------ | ------------------------- | ------------------- | ---------------------------------------------------------------------------------------------- |
| POST   | `/v1/jobs/{jobId}/status` | `job.update_status` | 400 `validation_failed`, 403 `permission_denied`, 404 `not_found`, 409 `illegal_status_change` |

- Body: `businessId`, `status` (`on_the_way` or `arrived`), `location?` (`lat` -90..90, `lng`
  -180..180, `accuracyMeters?` 0..100000). Answer 200: `job`
- `jobSchema` gains `stuck` (boolean) on every route that answers a job

## Decisions (autopilot, small and reversible)

- **The legal order lives in the database**, in a trigger on `jobs.jobs`, so every writer (this
  route, dispatch, the coming close) follows it: `new -> offered | accepted | canceled`,
  `offered -> accepted | canceled`, `accepted -> on_the_way | canceled`,
  `on_the_way -> arrived | canceled`, `arrived -> done | canceled`. `done` and `canceled` are
  final. An illegal jump fails with 23514; the route answers 409 `illegal_status_change`
- **Events are written by a trigger** on insert and on every status change, so offers, accepts,
  assigns and the coming close (B16) are recorded with no extra code. The row has the job, its
  business, the old and new status, the user (`auth.uid()`), the time and the point. A point
  comes only from `jobs.move_status`, through a setting local to its transaction
- **`job_events` is append-only** for every role, like `audit.log`, with one exception: clearing
  the point. `jobs.erase_event_points(person)` (granted to no one) clears a person's points for a
  deletion request (ADR 0011: personal values stay erasable); the flow that calls it is B64. The
  owner (`job.view_all`) reads the events of live jobs; the API reads only through definer
  functions
- **The point is personal** (the tech's location, ADR 0011): `lat`, `lng` and `accuracy_m` are
  logged in the audit as "changed". GPS is optional: "location (if allowed)"
- **Who moves a job** (8.6 "Accept, statuses, close": owner yes, tech own): the person it is
  given to, or anyone who sees every job (`job.view_all`), both with `job.update_status`. The
  event row keeps who did it. Anyone else gets 404
- **This route moves only to `on_the_way` and `arrived`.** `done` comes with close (B16, amount
  and parts) and `canceled` with its reason (B16)
- **Sending the status the job already has answers the job again** and adds no event: an offline
  retry (B28) is safe
- **Stuck is read, not stored**: `jobs.jobs.status_changed_at` is set on each change, and the job
  answer has `stuck = status on_the_way for more than 60 minutes`. No timer job is needed; the
  alert to the owner comes with notifications (B21, B22). "Not accepted in X minutes" is B22

## Out of scope

- A tech reading their own job's timeline (with its screen, B15). Erasing points on request and
  the job hard delete after its restore window, which `job_events` now holds back (B64)
- Done and cancel (B16), the owner board and realtime (B20), stuck alerts (B21, B22), customer SMS
  "on the way" (B30), opening maps on the phone (B15)
