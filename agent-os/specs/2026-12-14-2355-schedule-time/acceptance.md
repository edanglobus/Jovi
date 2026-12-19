# Acceptance: New job "Pick date & time" (B81)

Source: `reference/product-spec.md` F1 ("when (Now default, or date/time)") and its data rule "time
in UTC shown in business time zone", `reference/v0-acceptance.md` F1 ("a missing field is marked in
place") and F11 (board and calendar by the business time zone), and the approved design
`design/mobile/owner-companion-new-job/` (Full form). The app has no component test runner: app lines
test the feature logic (`features/new-job/*.test.ts`); the time line tests `@jovi/shared`.

## Business time (`@jovi/shared`)

- [x] Given 2026-12-15 09:00 in America/New_York, when it is turned into UTC, then it is 2026-12-15T14:00:00.000Z, and `businessClock` of that answer gives back the same day and minute
- [x] Given a time that does not exist on a spring-forward day (2027-03-14 02:30, America/New_York), when it is turned into UTC, then it moves forward to 03:30 local
- [x] Given a time that happens twice on a fall-back day (2027-11-07 01:30, America/New_York), when it is turned into UTC, then the first one (EDT, 05:30Z) is used

## New job form

- [x] Given a new form, when it opens, then When is "Now" and no `scheduledAt` is sent
- [x] Given the business is in America/Los_Angeles and the phone in America/New_York, when the owner picks Dec 15, 9:00 AM, then `scheduledAt` is 2026-12-15T17:00:00.000Z and the row shows the time with the business zone's short name
- [x] Given the picker opens with nothing picked, when it shows, then it starts at the business's now rounded up to the next 15 minutes
- [x] Given a picked time, when the owner switches back to "Now", then `scheduledAt` is cleared and not sent
- [x] Given "Pick date & time" with no time picked, or a picked time that has passed, when the owner taps Create job, then no request is sent and When shows "Required" or "Pick a time later than now" in place
- [x] Given a picked time, when the app is closed and opened again, then the draft shows "Pick date & time" with the same time
- [x] Given a draft saved before this change (no `when` field), when New job opens, then the draft loads with When "Now"
- [x] Given urgent is on, when a time is picked, then both `urgent` and `scheduledAt` are sent

## Screen states (`standards/mobile/features.md`)

- [x] Given the business time zone is loading or failed to load, when the owner taps "Pick date & time", then the picker does not open and a retry note shows; "Now" still sends

## Permissions

- [x] Given a person without `job.create` in the business, when Today shows, then there is no New job (unchanged from B12; the API still checks `job.create` on `POST /v1/jobs`) (`new-job/business.test.ts`)

## Out of scope

See `shape.md`: who gets it (B79), editing a job's time (B85), a time zone field for `job.create`
callers (needs-edan), a server check against past times.
