# Acceptance: Web New job Length chips (B272)

Sources: `reference/product-spec.md` F11 (`estimated_duration`, "default from `job_types`") and
F1; `reference/v0-acceptance.md` F11 ("a scheduled job shows in the tech's column at the right
time and length"); the approved web drawer `jobs-new-job-drawer.png` (`212:10536`, 2026-12-18,
"Same fields as the phone, with email, length and who gets it"); B143 spec
`2026-12-19-0530-per-job-length` (rules and error text). Tests: `form.test.ts` (logic) and
`new-job-drawer.dom.test.tsx` (drawer with the fake API) in `apps/web/src/features/new-job/`.

## Length chips

- [ ] Given no job type is picked, when the drawer shows, then no Length row shows
- [ ] Given the owner picks Water heater repair (90 min), when the Job card shows, then Length shows 1 h, 1 h 30 min, 2 h, Other with 1 h 30 min picked
- [ ] Given a job type of 45 minutes, when it is picked, then Other is picked and reads "Other · 45 min"
- [ ] Given the owner clicked 2 h, when they pick another job type, then the length goes back to that job type's length
- [ ] Given the owner clicked 2 h, when they pick the same job type again, then 2 h stays picked

## Other

- [ ] Given the owner clicks Other, when it opens, then a minutes box shows with the shown length in it
- [ ] Given the owner types 150 in Other, when Create job is pressed, then createJob is sent with `durationMinutes` 150
- [ ] Given the owner types 0, 2000 or "abc" in Other, when Create job is pressed, then nothing is sent and "Enter 5 to 1440 minutes." shows under Length
- [ ] Given the API answers 400 `validation_failed` with path `durationMinutes`, when the answer comes back, then its message shows under Length

## Sending and the draft

- [ ] Given the owner did not touch Length, when Create job is pressed, then createJob is sent with the job type's length as `durationMinutes`
- [ ] Given the owner clicked 2 h, when Create job is pressed, then createJob is sent with `durationMinutes` 120
- [ ] Given the owner clicked 2 h, when the drawer is closed and opened again, then 2 h is still picked
- [ ] Given a draft saved in the tab before this change (no length), when the drawer opens, then the draft loads with the job type's length

## Permissions (display only; the API checks every call)

- [ ] Given someone without `job.create` in any business, when an owner page shows, then there is no New job button, so no Length chips (unchanged from B156)
- [ ] Given businesses A and B, when the drawer sends a length, then it goes with the first business (by id) with `job.create`, as every other field (unchanged from B156)

## Out of scope

- Helper text under Length: the phone has it (N.1), the web design does not
- A 3 h chip: the phone has it, the web design shows 1 h, 1 h 30 min, 2 h, Other
- Changing a job's length after create on web (no edit screen calls `editJob` yet)
- Showing the length in the Who gets it line or the jobs table
- Moving the New job form rules (phone and web) down to `@jovi/shared` (B156 follow-up)
