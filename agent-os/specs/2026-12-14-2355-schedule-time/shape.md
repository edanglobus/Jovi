# Shape: New job "Pick date & time" (B81)

## Scope

F1 "when (Now default, or date/time)" on the phone. The New job form's **When** row becomes the
design's two-part segment **Now | Pick date & time**. "Pick date & time" opens the phone's own date
and time picker (no new screen); the picked time is shown and sent as `scheduledAt` (UTC) in
`POST /v1/jobs`. The time the owner picks is a time **in the business time zone**, never the
phone's (product-spec "time in UTC shown in business time zone"). Builds on B12
(`../2026-12-14-1150-create-job-screen/`). Design: `design/mobile/owner-companion-new-job/`
(Full form, "When" segment) and `design/mobile/states-new-job/`.

## Routes

None new or changed. `createJob` already takes `scheduledAt` ("UTC; leave out for now").

## Where the business time zone comes from

- The API has **no route made for this**: no "get business" route, the token claim holds only ids
  and actions, and `listJobTypes` does not answer it. Today only `getBoard` and `getCalendar`
  answer `timeZone`, both need `job.view_all`
- In V0 only the owner role holds `job.create`, and the owner holds every action, so New job reads
  `timeZone` from `getBoard` for the same business (`use-business-time-zone.ts`, its own query key,
  long `staleTime`; the board feature's polling hook is not reused). Small and reversible: when a
  role can create jobs without `job.view_all`, the API should answer the zone on a route New job
  already calls (asked in the PR: `needs-edan`)
- **Cost**: `getBoard` loads the whole board (today's jobs) just to read `timeZone`. Accepted for
  V0 (once per session, cached); a small zone route is follow-up issue #168
- Zone not loaded yet, or failed: "Now" still works; "Pick date & time" shows a short retry note
  instead of opening the picker. A time already in the draft is still sent (it is UTC already),
  so its row stays shown in the phone's zone with the zone name, next to the retry note

## Decisions (autopilot, small and reversible)

- **Wall time to UTC lives in `@jovi/shared`** next to `businessClock` (`packages/shared/src/calendar`):
  `businessTimeToUtc(day, minute, timeZone)`, so the owner web (calendar, later New job) converts
  the same way (reuse rule). Daylight saving: a time that does not exist (spring forward, 2:30)
  moves forward by the gap (3:30); a time that happens twice (fall back, 1:30) takes the first one
- **The picker's Date is only a carrier of wall-clock fields**: the app reads its local year, month,
  day, hour and minute and treats them as the business's wall time. It opens on the business's
  "now" rounded up to the next 15 minutes, or on the time already picked
- **Picker**: `@react-native-community/datetimepicker` through `npx expo install` (in Expo Go, no
  dev build). Android: date dialog, then time dialog; iOS: the system picker in a small sheet.
  `minimumDate` = now, so the past can't be picked on screen; the form still checks
- **A time that has passed** (picked earlier, or an old draft) blocks Create job and shows
  "Pick a time later than now" under When, like "Required" (F1 "a missing field is marked in place")
- **Shown as** `formatDate(..., { timeZone: business, show: "dateTime" })` on the segment's row.
  When the phone's zone is not the business's, the zone's short name is added (`EST`), so the owner
  travelling never misreads it
- **Draft** keeps `when: "now" | "scheduled"` and `scheduledAt` (UTC or null), with defaults, so a
  draft saved before B81 still opens. Back to "Now" clears `scheduledAt`
- **Urgent** stays its own toggle and works with both choices (F1 lists them side by side)
- **Segment** stays in `features/new-job/components` (only this screen). It moves to `@jovi/ui` when
  a second screen needs it (reuse rule, same as B12's chips)

## Out of scope

- Who gets it and "Send job": B79. Business picker: B80
- Editing a job's time after it is created: B85
- An API route or field that answers the business time zone to `job.create` callers (needs-edan)
- A server check that `scheduledAt` is not in the past (the API takes any UTC time today)
- Job length / end time on the form (calendar reads it from the job type)

## Touches

`apps/mobile/src/features/new-job`, `apps/mobile/src/i18n`, `apps/mobile/package.json` (+ lockfile,
datetimepicker), `packages/shared/src/calendar` (+ its line in `packages/shared/src/index.ts`).
No tables, no routes, no migrations.
