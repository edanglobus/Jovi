# Acceptance: Shared assign helpers for web calendar and job drawer (B263)

Sources: PR 390 (B255) note "sharing is a follow-up" in `features/jobs/assign.ts`; the B147,
B228 and B255 specs (behavior unchanged); `standards/web/app.md` (one door, shared code moves
down). Tests: `features/ui/assign.test.ts` (new), `features/calendar/assign.test.ts`,
`features/jobs/assign.test.ts` (one test each added), existing DOM tests unchanged.

## Same behavior as before

- [ ] A1. Given the existing tests in `calendar/assign.test.ts`, `jobs/assign.test.ts`, `calendar/hooks/use-assign.dom.test.tsx` and the jobs and calendar page DOM tests, when they run after the move, then they pass with no test changed
- [ ] A2. Given a start of 4:30 PM and 60 minutes, when the shared `rangeText` runs, then it reads "4:30–5:30 PM"; given 11:30 AM and 60 minutes, then "11:30 AM–12:30 PM"
- [ ] A3. Given a free tech with freeFrom 3:10 PM, when the shared `techRow` runs, then it has the tech's id and name, "Free from 3:10 PM", a "Free" success pill and is pickable; a tech holding the job reads "Has this job now", "Now", muted, not pickable
- [ ] A4. Given an overlapping tech whose clash is a job on the calendar, when the shared `techRow` runs with that job, then the detail names the job and its time; with no jobs given, then the time only
- [ ] A5. Given an overlapping tech then a free one, when the shared `techRows` runs, then the free tech comes first
- [ ] A6. Given no picked tech, when the shared `mainButton` runs, then it reads "Pick a tech" and is off; given Dani picked, then "Assign to Dani" (assign) or "Move to Dani" (move)
- [ ] A7. Given a busy tech with a clash and another free tech, when the shared `busyText` runs, then it gives the title, the overlap body, "Free at" the job's time and the free tech; with no clash, then the short body
- [ ] A8. Given codes job_not_open, validation_failed, not_found, null and an unknown code, when the shared `assignErrorReason` runs, then it gives the calendar's reasons; `failureView` adds Try again only for null and service_unavailable

## One shared door

- [ ] A9. Given `features/ui/index.ts`, when it is read, then it exports `timeLabel`, `timeText`, `rangeText`, `techRow`, `techRows`, `mainButton`, `busyText`, `isNetworkFailure`, `assignErrorReason` and `failureView`
- [ ] A10. Given the calendar feature, when its `rangeText`, `techRow`, `assignErrorReason`, `isNetworkFailure` (`assign.ts`) and `timeLabel` (`calendar.ts`) are compared with `features/ui`, then they are the same functions
- [ ] A11. Given the jobs feature, when its `rangeText`, `techRows`, `assignErrorReason` and `isNetworkFailure` (`assign.ts`) are compared with `features/ui`, then they are the same functions, and its `mainButton` gives the shared assign labels
- [ ] A12. Given `pnpm boundaries`, when it runs, then no file in `features/jobs` imports `features/calendar` and none imports another feature's internals

## Permissions

- [ ] A13. Given an owner without `job.assign`, when the calendar or the job drawer shows, then no assign drawer or Choose a tech shows (unchanged; covered by the existing DOM tests in A1)

## Out of scope

- Sharing the hooks (`use-assign.ts`, `use-choose-tech.ts`): different query keys, cache rules and tech_busy rules
- Sharing the drawer and Tech busy components, or the tech list loading/error state
- Any copy, i18n key, design, API or database change
