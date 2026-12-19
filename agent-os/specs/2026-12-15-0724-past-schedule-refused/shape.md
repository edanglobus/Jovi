# Shape: Create job refuses a past scheduled time (B160)

## Scope

B81 (`../2026-12-14-2355-schedule-time/`) lets the owner pick a date and time; the app blocks a
time that has passed, but the API takes any UTC time (B81 "Out of scope", raised again by the
B81 AI review). "The app shows, the API decides": `POST /v1/jobs` now refuses a `scheduledAt`
more than **5 minutes** before now. The app check stays as a hint; no app change.

## Route (contract changed, no new route)

`POST /v1/jobs` (`createJob`, access `job.create`), body unchanged:

- `scheduledAt` older than now minus `SCHEDULED_AT_GRACE_MINUTES` (5): **400 `validation_failed`**,
  `details: [{ path: "scheduledAt", message: "Pick a time later than now" }]`
  (`scheduledInPast` in `packages/shared/src/contract/jobs.ts`)
- Left out (Now job), or within the grace, or in the future: unchanged, 201
- Same `id` sent again (retry after a lost answer): still answers the saved job (201), even when
  its `scheduledAt` has passed by now. An id taken by someone else is still 409 `job_id_taken`

Why 400 and not a new 409 code: the time is a wrong field value, and the app already marks
`validation_failed` details in place by path (`features/new-job/send.ts`, `fieldErrorsFrom`), so
the When row shows the message with no app change (F1 "a missing field is marked in place").

## Where the check lives: `jobs.create_job` (one migration)

- In the definer function, **after** the "same id already saved" branch and before the job type
  check, so a replay never reaches it. A check in `createJob` (application) would run before the
  repo and refuse the replay of an old create
- One clock: the database's `now()`. The API server's clock is not used, so API and DB can't
  disagree; tests in SQL can move the time with fixed inputs (`now() - interval '6 minutes'`)
- New answer `{ outcome: "scheduled_in_past" }`; `jobs.repo.ts` parses it, `createJob` maps it to
  `{ code: "invalid", problems: [scheduledInPast] }`, the route already turns `invalid` into 400
- Migration `create or replace function jobs.create_job(...)` with the **same signature**, body
  copied from `20261213223000_create_job.sql` plus the check; grants stay (same signature)

## Why a 5 minute grace

- The picker opens on the business's now **rounded up** to the next 15 minutes, so a normal pick
  is in the future; the grace is only for edge cases
- A phone clock a minute or two off (manual clock, no network time), and the time from tapping a
  time to the save landing (filling the rest of the form, slow network, a retry whose first send
  never arrived) should not throw the owner's job back
- 5 minutes in the past is the same as "now" for a locksmith call; anything older is a mistake
  (stale draft). Small and reversible: one constant plus one SQL interval, a DB test pins both

## Other routes that set `scheduledAt`

None. Job edit (B85) is not built; its spec must reuse this rule (note for B85). Dispatch and
calendar only read it. B95 calendar slot hands a slot to New job, which sends through `createJob`.

## Out of scope

- Any change in the app (the hint stays as is) and the web New job (B156)
- A limit on how far in the future a time may be (new product decision, not asked)
- Editing a job's time (B85)
- Jobs created before this change with a past time (left as they are)

## Touches

`packages/shared/src/contract/jobs.ts` (+ `index.ts`, `apps/api/openapi.yaml`),
`apps/api/src/modules/jobs` (application `create-job.ts`, `adapters/db/jobs.repo.ts`, tests),
`supabase/migrations/2026121508xxxx_past_schedule_refused.sql` (function `jobs.create_job`),
`supabase/tests/create_job.sql`. Table `jobs.jobs` read only; no table or column change.
