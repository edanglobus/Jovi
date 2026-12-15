# Shape: Who is free for a job's time (B145)

## Scope

The API under the web assign drawer (`design/web/calendar-week-and-assign`, approved
2026-12-14: "Assign tech / Drawer", "Move to another tech / Drawer", the "suggests who is free"
line of "Tech busy"). For one job, list every tech who can take jobs and, for the job's time,
whether each is free or how much they overlap and with which job. Free first. Read only: assign
and move stay with `assignJob` and B147. No web code.

## Route

| Method | Path                           | Access       | Errors                                                            |
| ------ | ------------------------------ | ------------ | ----------------------------------------------------------------- |
| GET    | `/v1/jobs/{jobId}/free-techs`  | `job.assign` | 400 `validation_failed`, 403 `permission_denied`, 404 `not_found` |

- `getFreeTechs`, tag `jobs`. Params `jobId`; query `businessId`. Answer 200:
  `{ jobId, timeZone, start, minutes, techs: FreeTech[] }`.
  `FreeTech` = `{ id, name, current, overlapMinutes, freeFrom, freeUntil, clashes: [{ jobId, start, minutes }] }`
- 404 `not_found`: the caller is not in the business, or no such job there (deleted counts as none)
- Access `job.assign`, the key of `assignJob`: the drawer exists to assign, and the answer shows
  no more than `tech_busy` already does (job ids) plus their times. Checked twice: `assertCan`
  in the route and `platform.can(business, 'job.assign')` live in the database (42501)
- Read through `jobs.free_techs(business, job)`, a definer function granted to `jovi_api` only.
  Null = no such job (404). New migration, functions only, no table change

## Rules

- **Job's time**: `jobs.job_start` and the job type's `duration_minutes`, as the calendar and the
  overlap check (B23). Echoed as `start`, `minutes` ("Times are for 5:00-6:00 PM")
- **Which techs**: `identity.accepter_ids(business)` (active members who can take jobs, the same
  list `assign_job` accepts, so every listed tech can be picked), plus the job's current tech
  when it has one (`current: true`, the "Now" mark of the move drawer). Names through
  `identity.member_name`
- **Overlap is B23's rule, unchanged**: another job of the same tech in this business, not
  deleted, status accepted / on the way / arrived, whose `[start, start + minutes)` meets this
  job's range; touching ends are not an overlap; the job itself never counts. `clashes` are
  exactly the ids `jobs.tech_busy_job_ids(business, tech, job)` gives, so a tech with no clash
  is never answered 409 `tech_busy` by assign, and one with a clash always is
- **overlapMinutes**: minutes of this job's range covered by at least one clash (two clashes
  that cover the same minutes count once). 0 = free
- **freeFrom / freeUntil** (the drawer's "Free from 4:30 PM", "last job ends 3:10 PM", "Free
  until 12:15 PM", "Free 10:30 AM-1:00 PM"): among the tech's jobs that count for overlap and
  start on the job's business day (business time zone), `freeFrom` = the latest end at or
  before this job's start, `freeUntil` = the earliest start after this job's start. Null = none
  that day ("Free all afternoon" is the web's wording for null)
- **Order**: free first, then fewer overlap minutes, then name, then id
- **Personal data**: tech id and name, times and job ids only. No customer, address, phone,
  money or job type of other jobs (the web already holds the day's calendar blocks)

## Decisions (autopilot, small and reversible)

- Path is a sub-resource of the job, `GET` (read, no change); `businessId` in the query, as
  `getOffer`
- Any job of the business answers, whatever its status: which jobs can be assigned or moved is
  the assign and move routes' rule (B147), not this read's
- No time zone math in the API: the database finds the business day, as `jobs.calendar`

## Out of scope

- The drawer, preview block, tech busy dialog and assign error screens (B147, web)
- Moving an accepted job to another tech, telling both techs (B147)
- Per-job length (B143): when it lands it changes `tech_busy_job_ids`, and this list must follow
- Jobs the tech holds in another business, availability and time off (F11 V1), suggest only free
  techs (F11 V1), distance or area
