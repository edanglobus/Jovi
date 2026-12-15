# Acceptance: Calendar slot opens New job, overlap dialog on assign (B137)

Source: `reference/product-spec.md` F11 ("tap an empty slot to create a job with time and tech
filled; overlap warning"), `reference/v0-acceptance.md` F7, F11 ("Assigning over an existing job
shows an overlap warning"), product-spec data rule "time in UTC shown in business time zone", and
the approved designs `design/mobile/owner-companion-calendar/` (New calendar slot) and
`design/mobile/owner-companion-new-job/` (Full form). The app has no component test runner: lines
test the feature logic (`features/calendar/slot.test.ts`, `features/new-job/*.test.ts`).

## Slot (calendar)

- [ ] Given the Day view of Dec 11 in America/New_York, when the owner taps Mike's column at 6:10 PM, then the slot is Mike at 2026-12-11 18:00 business time (`scheduledAt` 2026-12-11T23:00:00.000Z)
- [ ] Given a tap at 6:40 PM, when the slot is made, then it starts at 6:30 PM (30-minute steps)
- [ ] Given a tap in the Unassigned column, when the slot is made, then it has the time and no tech
- [ ] Given a slot that starts before the business's now, when the owner taps it, then no sheet opens
- [ ] Given a tap on a job block, when it lands, then no slot is made
- [ ] Given Mike's slot, when the sheet shows, then it reads "New job at 6:00 PM with Mike?" with chips "Today 6:00 PM" and "Mike" and the button "Review scheduled job"; for an Unassigned slot it reads "New job at 6:00 PM?" with only the time chip
- [ ] Given "Review scheduled job", when it is tapped, then New job opens with the calendar's `businessId`, the slot's `scheduledAt` and the tech's id and name

## New job from a slot

- [ ] Given New job opened from Mike's slot, when it shows, then When is "Pick date & time" at that time and Who gets it shows "Assign directly" selected with Mike's name
- [ ] Given a saved draft with a phone and address, when New job opens from a slot, then the draft's When and tech are replaced by the slot's and the phone and address stay
- [ ] Given a draft saved before this change (no `assignTo`), when New job opens, then it loads with no tech
- [ ] Given the tech is cleared with X, when the owner taps Create job, then only Create job is sent (no assign)
- [ ] Given a tech in the draft, when Create job succeeds, then `assignJob` is sent for the new job with that `techId`, the same `businessId` and `allowOverlap` false
- [ ] Given assign answers 200, when it lands, then New job closes as after a normal create

## Overlap dialog (`tech_busy`)

- [ ] Given assign answers 409 `tech_busy` with Mike's 4:30-5:30 PM outlet repair in `busyJobIds` and in the held calendar, and this job type lasts 60 min at 5:00 PM, when the dialog shows, then it reads "Mike is busy then", "Mike is booked 4:30–5:30 PM (Outlet repair). This job is about 1 hour, so it overlaps by 30 min.", "Pick another tech" and "Assign to Mike anyway"
- [ ] Given a busy job id not in the held calendar, when the dialog shows, then it reads "Mike has another job then."
- [ ] Given "Assign to Mike anyway", when it is tapped, then `assignJob` is sent again for the same job with `allowOverlap` true, and no second Create job is sent
- [ ] Given "Pick another tech", when it is tapped, then the dialog and New job close and the calendar shows, with no assign sent

## Assign failed otherwise

- [ ] Given Create job succeeded and assign failed offline, when the owner taps Try again, then only `assignJob` is sent again (no second job)
- [ ] Given assign answers `job_not_open`, `validation_failed` or another error, when it lands, then New job says the job was created but not given to Mike, with the API's message

## Permissions

- [ ] Given a person with `job.view_all` but without `job.create` in the calendar's business, when they tap a slot, then no sheet opens
- [ ] Given a person with `job.create` but without `job.assign` there, when they tap a tech's slot, then the sheet has only the time and New job gets no tech
- [ ] Given a person in businesses A and B, when they tap a slot on B's calendar, then Create job and assign name business B
- [ ] Given a person without `job.assign` who still sends assign, when it lands, then the API answers 403 (unchanged, B13; covered by the dispatch route tests)
- [ ] Given a saved draft with Mike, when New job opens without a slot and the person still has `job.assign`, then Mike stays (shown with his X)
- [ ] Given a saved draft with Mike, when New job opens after the person lost `job.assign` there, then the tech is dropped and only Create job is sent

## Out of scope

- Where "Pick another tech" leads (design missing, needs Edan); here it returns to the calendar
- Other Who gets it options and Assign directly without a slot (B79); per-job length (B143)
- Any API, contract or table change
