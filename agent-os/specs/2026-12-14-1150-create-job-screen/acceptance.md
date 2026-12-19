# Acceptance: Create job screen with draft saved on device (B12)

Source: `reference/v0-acceptance.md` section "F1 Create a job" (approved by Edan) and the approved
design `design/mobile/owner-companion-new-job/` (approved 2026-12-13). The app has no component
test runner (vitest, pure TS), so each app line tests the feature logic the screen calls
(`features/new-job/*.test.ts`). API lines test the route and the database function.

## F1 Create a job (v0-acceptance)

- [x] Given phone, address or job type is empty, when the owner taps Create job, then no request is sent and each empty field shows "Required" in place
- [x] Given the API refuses a field (400 `validation_failed`), when the answer comes back, then the error shows under that field (phone, address, job type or a custom field)
- [x] Given a phone of a known customer, when it is typed in full, then name and last address fill in (only empty fields) and the past job count shows
- [x] Given "(555) 123-4567" or "5551234567", when it is looked up or sent, then both go as the same E.164 number
- [x] Given the phone already has an open job (409 `open_job_exists`), when the owner taps Create job, then a warning shows and "Create anyway" sends again with `allowOpenJob` and the same job id
- [x] Given a job type is picked, when the form shows, then that type's custom fields show; a required one left empty blocks sending and shows "Required"
- [x] Given an unsent draft, when the app is closed and opened again, then New job shows the draft as it was
- [x] Given the job was created, when the answer comes back, then the draft is cleared and the sheet closes

## Job types route

- [x] Given a member of a business, when they ask `GET /v1/job-types?businessId=`, then they get its live job types in pack order with their custom fields
- [x] Given someone not in the business, when they ask, then the answer is 404 `not_found` and no job types
- [x] Given a deleted job type, when the list is read, then it is not in the list

## Screen states (`standards/mobile/features.md`)

- [x] Given job types are loading, failed to load, or the phone is offline, when New job opens, then it shows a loading, retry or offline state instead of the job type tiles; the draft can still be typed
- [x] Given sending fails on the network, when the owner taps Create job, then the draft stays and a retry message shows
