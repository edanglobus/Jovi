# Acceptance: New job drawer on web (B156, W3b)

Sources: `reference/v0-acceptance.md` F1 and F2, `reference/product-spec.md` F1, Edan #183
(drawer, not page), approved designs `design/web/new-job` and
`design/web/04-new-job-owner-and-dispatcher` (2026-12-13), specs B12, B79, B81, B82, B207.
Tests: `features/new-job/*.test.ts` (logic) and `*.dom.test.tsx` (drawer with hooks, fake API).

## Opening

- [x] Given someone with `job.create` in a business, when an owner page shows, then the sidebar has a New job button; without `job.create` anywhere it has none
- [x] Given the New job button, when it is pressed, then the New job drawer opens with Phone, Name, Address, Job type, Price quoted, When, Where did they find you and Who gets it, in that order

## F1 Create a job

- [x] Given phone, address or job type is empty, when Send job is pressed, then no request is sent and each empty field shows "Required"
- [x] Given the API refuses a field (400 `validation_failed`), when the answer comes back, then its message shows under that field
- [x] Given the phone of a known customer, when it is typed in full, then name and last address fill in (only empty fields), "Found: <name> · <n> jobs" shows and the address reads "Last used address"
- [x] Given "(718) 555-0142" or "7185550142", when it is looked up or sent, then both go as +17185550142
- [x] Given the phone already has an open job (409 `open_job_exists`), when Send job is pressed, then a warning shows and "Create anyway" sends again with `allowOpenJob` and the same job id
- [x] Given the open job warning, when the phone is changed, then the warning goes and Send job sends without allowOpenJob
- [x] Given job types loaded, when a type is picked, then its custom fields show; a required one left empty blocks sending with "Required"
- [x] Given a type with a price range, when it is picked, then "Usual $95–$185" shows under Price quoted; "$150" is sent as 15000 cents and "abc" shows "Enter an amount like 150 or 150.50."
- [x] Given a typed draft, when the drawer is closed (Save draft or X) and opened again, or the page reloads in the same tab, then the draft shows as it was
- [x] Given the job was created and given out, when the answer comes back, then the draft is cleared, the drawer closes and the board, calendar and jobs lists are asked again

## Address (B82, B207)

- [x] Given 3 or more typed characters, when typing pauses, then up to 5 suggestions show; picking one fills the address and Send job sends its `placeId`
- [x] Given a picked address, when it is typed over, then no `placeId` is sent
- [x] Given the address service is down (503 `maps_unavailable`), when typing, then no list shows and the typed address can still be sent

## When (B81)

- [x] Given Now (the default), when the job is sent, then no `scheduledAt` is sent
- [x] Given Pick date & time and a business in America/Chicago, when 2026-12-19 14:00 is picked, then `scheduledAt` is 2026-12-19T20:00:00.000Z
- [x] Given a picked time in the past, when Send job is pressed, then no request is sent and "Pick a time later than now" shows

## Who gets it (B79)

- [x] Given `job.assign` and `job.accept`, when the drawer opens, then Who gets it shows Send to all (chosen) and I'll take it; without `job.accept`, only Send to all
- [x] Given Send to all, when Send job is pressed, then the job is created and then offered to everyone (`sendOffers` with no `techIds`)
- [x] Given I'll take it, when Send job is pressed, then the job is created and then assigned to the signed-in person
- [x] Given no tech can take it (409 `no_techs`), when the offer answer comes back, then "The job was created, but no tech is available to take it now." shows with Done, and no second job is made
- [x] Given the job was created but no tech can take it, when the drawer is closed with its X, then the lists are asked again and the next drawer starts empty
- [x] Given the offer or assign did not reach the API, when Try again is pressed, then only the offer or assign is sent again
- [x] Given I'll take it and the person has another job then (409 `tech_busy`), when "Assign anyway" is pressed, then the assign is sent again with `allowOverlap`

## States

- [x] Given job types are loading or failed, when the drawer shows, then a loading line or a "Try again" shows instead of the chips, and the rest can still be typed
- [x] Given sending fails on the network, when Send job is pressed, then the draft stays and "No connection. Your draft is saved; try again soon." shows

## Permissions (display only; the API checks every call)

- [x] Given no `job.assign`, when the drawer opens, then Who gets it is hidden, the button reads Create job and only `createJob` is sent
- [x] Given no `customer.view`, when a full phone is typed, then no lookup is asked
- [x] Given businesses A and B, when the drawer opens, then it works in the first business (by id) with `job.create`

## Out of scope

- Pick techs and Assign directly: no approved web design picks techs inside New job (phone has
  its own step). Proposed row; until then the web rows are hidden
- Urgent and Notes: not on the approved drawer design
- A "Job sent" toast on web (no web design; B233 adds Undo on the phone toast)
- The calendar's Create job button and slot prefill (calendar page, own row)
- The 04 full page layout (Edan #183 chose the drawer)
- Moving the phone's form rules to `@jovi/shared` (B233 changes them now; follow-up)
