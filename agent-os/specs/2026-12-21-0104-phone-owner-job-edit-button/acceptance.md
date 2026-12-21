# Acceptance: Phone Owner job Edit job button and job type picker (B311)

Sources: approved designs (Edan 2026-12-21, Figma section `251:8831`)
`owner-job-job-detail-edit-job.png` (`252:8929`) and `owner-job-edit-job-job-type-picker.png`
(`252:9008`); B273 spec `2026-12-20-2250-owner-job-edit` (Out of scope, "Sending", web
`canEditJob` and `jobTypeOptions`); `reference/product-spec.md` F1 Behavior ("free edit before
accept; edit after accept notifies the tech"), F11 (`estimated_duration` "default from
`job_types`"); `reference/v0-acceptance.md` F1 ("a required custom field blocks sending").
Tests: phone `apps/mobile/src/features/owner-job/owner-job.test.ts` and `edit-job.test.ts`.

## Owner job Edit job button (design `252:8929`)

- [x] Given an open job (new, offered, accepted, on the way, arrived) and an owner with `job.create` in its business, when Owner job shows, then it has "Edit job" under the Status, Price and Tech share rows
- [x] Given a done or canceled job, when Owner job shows, then there is no Edit job
- [x] Given Edit job, when the owner taps it, then the Edit job screen opens for that job and business (`ownerJobEditRoute`)

## Job type picker (design `252:9008`)

- [x] Given Edit job of an AC service call job, when the owner taps the job type card, then the "Job type" sheet shows "Picking a type sets its usual length. You can still change it.", the business's job types in pack order, each with "Usually 1 h 30 min" style lengths, AC service call picked, and Cancel
- [x] Given a job whose own type row is no longer live (edited later, B112), when the sheet shows, then that type shows first and is picked
- [x] Given the sheet, when the owner taps Water heater repair (120 min), then the sheet closes, the card shows "Water heater repair" and "Job type · usually 2 h", and Length shows 2 h picked
- [x] Given the sheet, when the owner taps Cancel, then the sheet closes and the job type and Length stay as they were
- [x] Given the owner picked the job's own type again, when they tap Save changes with nothing else changed, then nothing is sent and the screen goes back
- [x] Given the owner picks Water heater repair and does not touch Length, when they tap Save changes, then editJob is sent with `businessId`, `jobTypeId` (Water heater repair), `customFields` {} and no `durationMinutes`
- [x] Given the owner picks Water heater repair then taps 1 h, when they tap Save changes, then editJob is sent with `jobTypeId`, `customFields` {} and `durationMinutes` 60
- [x] Given the owner picks a new type and a new start time, when they tap Save changes, then editJob is sent with `jobTypeId`, `customFields` {} and `scheduledAt`, and no `durationMinutes`
- [x] Given a job type with a required custom field, when the save answers 400 with path `customFields.<key>`, then its message shows under the job type card and the screen stays
- [x] Given the save answers 400 with path `jobTypeId`, when it comes back, then its message shows under the job type card
- [x] Given a picked type and the save answers 409 `tech_busy`, when the owner taps Save anyway, then editJob is sent again with the same `jobTypeId`, `customFields` and `allowOverlap` true

## Permissions

- [x] Given a signed-in person without `job.create` in the job's business, when Owner job shows, then there is no Edit job (display only; the API checks every call, B273)
- [x] Given `job.create` only in business A, when Owner job shows a job of business B, then there is no Edit job
- [x] Given an owner of business A, when the edit sends a job of business B, then the API answers 404 and the screen shows "This job can't be edited anymore." (B273, unchanged)

## Out of scope

- Custom fields on edit: a type with a required custom field is refused and its message shows
  under the job type card (B273 decision); filling them in on the phone needs a design (Edan)
- Address, notes, urgent, price, lead source and reassigning the tech (B273 Out of scope)
- Web: done in B273
