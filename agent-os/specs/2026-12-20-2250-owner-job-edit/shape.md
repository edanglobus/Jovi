# Shape: Owner job edit (B273)

The owner changes a job's time, job type and length after it was made. The API is done:
`editJob` (`PATCH /v1/jobs/{jobId}`, B85, B204, B143) changes only the fields sent, answers
`tech_busy` for a taken job whose new window overlaps another taken job of its tech (resend with
`allowOverlap`), and notifies the job's tech (`job_changed`). No client calls it yet (#451 Out of
scope). This item adds the two screens that call it, and the few job detail fields they need.

Designs (approved 2026-12-20): phone E.1 `owner-job-edit-job-default.png` (`223:21800`), web
`jobs-edit-job-drawer.png` (`222:11608`) opened from the drawer's Edit job button
(`jobs-job-drawer-tech-share-row.png`, `222:12213`).

## Routes (no new route)

| Method | Path               | Access         | Change                                                         |
| ------ | ------------------ | -------------- | -------------------------------------------------------------- |
| GET    | `/v1/jobs/{jobId}` | `job.view_all` | answer `job` gains `jobTypeId`, `durationMinutes`, type length |
| PATCH  | `/v1/jobs/{jobId}` | `job.create`   | none; the screens call it                                      |

- **Contract, left for test-writer** (would break the served answer now): `jobDetailSchema`
  gains `jobTypeId: z.uuid()` (the job's own type row), `durationMinutes: z.int()` (the job's
  length) and `jobType.durationMinutes: z.int()` (the type's length, for "usually 1 h 30 min").
  Then `pnpm contract`
- **Database**: one migration `jobs.job_detail` (latest `20261220213000_job_detail_price_range`)
  adds `job_type_id`, `duration_minutes` and `job_type.duration_minutes`. Same signature,
  `create or replace`, grants stay. No table change
- **API**: `get-job-detail.ts` row schema and fakes read the three fields

## Phone (`apps/mobile/src/features/owner-job`, design E.1)

New screen `OwnerJobEditScreen` and route `ownerJobEditRoute(jobId, businessId)` (Expo Router
file under `src/app/owner-job/`). Logic in a plain `edit-job.ts` (tested in node), the save in a
hook. Header: Cancel (back, nothing sent), "#1047 · Dani Levi" (number, tech name when any), title
"Edit job". Job type card: name and "Job type · usually 1 h 30 min" (display only here, see Out of
scope). Date and Start time fields open the phone's picker in the business zone (reuse New job's
`when.ts` helpers through the new-job door). Length: New job's `LengthChips` (1 h, 1 h 30 min, 2 h,
3 h, Other, helper text), exported from the new-job door, no copy. Save changes sends only what
differs from the saved job; nothing differs = go back, nothing sent. `tech_busy`: New job's
`overlapDialog` words (title, body) with buttons "Change time" and "Save anyway"; Save anyway
resends with `allowOverlap: true`. Saved: back to Owner job, which refetches.

## Web (`apps/web/src/features/jobs`, design `jobs-edit-job-drawer.png`)

The job drawer's footer gains "Edit job" for an open job (new, offered, accepted, on the way,
arrived) when the owner holds `job.create` and `job.view_all` in the job's business. It turns the
drawer into "Edit job · #1047": Job card (subtitle "#1047 · Dani · offered jobs get the new
time"), Job type select (the business's job types; the job's own type shows as picked), Date,
Start time, Length chips (New job's 1 h, 1 h 30 min, 2 h, Other, moved down to `features/ui` or
exported from the new-job door), and the info line "Dani gets a push with the new time. If Dani is
busy then, you see the same overlap check as New job." when someone other than the signed-in
owner holds the job. Footer: Cancel (back to the job view) and Save changes. `tech_busy` opens the
calendar's Tech busy words (`busyText` in `features/ui`) in a `Dialog` with "Change time" and
"Save anyway". Saved: the drawer shows the job again and the jobs table and detail refetch.

## Sending (both)

- Time changed: `scheduledAt` (UTC from the business zone's date and time)
- Job type changed: `jobTypeId` with `customFields: {}`; length untouched follows the new type
  (the API does it), a length the owner picked after it is sent as `durationMinutes`
- Length changed: `durationMinutes`
- 400 `validation_failed`: the message shows under the field of its path (`scheduledAt` under
  Start time, `durationMinutes` under Length, `jobTypeId` and `customFields.*` under Job type);
  404 and 409 `illegal_status_change`: "This job can't be edited anymore." and the job reloads;
  other failures and offline: "Couldn't save the changes. Try again."

## Decisions (autopilot, small and reversible)

- **Overlap buttons "Change time" and "Save anyway"**: the designs say "same overlap check as New
  job"; New job's "Pick another tech" doesn't fit an edit (the tech is not changed here)
- **A job type change sends no custom fields**: neither design shows them; a type with a required
  custom field is refused by the API (F1 "a required custom field blocks sending") and its
  message shows under Job type
- **A Now job (no time)** shows its created time in Date and Start time; untouched, no
  `scheduledAt` is sent
- **Error words** above are new, short and in `t()`
