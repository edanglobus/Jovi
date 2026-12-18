# Acceptance: New job drawer on web (B156, W3b)

Sources: `reference/v0-acceptance.md` F1 and F2, `reference/product-spec.md` F1, Edan #183
(drawer, not page), the approved design `design/web/new-team-actions-job-money-insights-and-log-in-web/jobs-new-job-drawer.png`
(Figma `212:10536`, 2026-12-18) and its README, the B156 backlog row (B79, B81, B82 parts),
specs B12, B79, B81, B82, B207. Tests: `features/new-job/*.test.ts` (logic) and
`*.dom.test.tsx` (drawer with hooks, fake API).

## Opening

- [x] Given someone with `job.create` in a business, when an owner page shows, then the sidebar has a New job button; without `job.create` anywhere it has none
- [x] Given the New job button, when it is pressed, then the New job drawer opens with three cards: Customer (Name, Phone, Email (optional), Address), Job (Job type, Price, When) and Who gets it, and a footer with Cancel and Create job

## F1 Create a job

- [x] Given phone, address or job type is empty, when Create job is pressed, then no request is sent and each empty field shows "Required"
- [x] Given the API refuses a field (400 `validation_failed`), when the answer comes back, then its message shows under that field
- [x] Given the phone of a known customer, when it is typed in full, then name and last address fill in (only empty fields), "Found: <name> · <n> jobs" shows and the address reads "Last used address"
- [x] Given "(718) 555-0142" or "7185550142", when it is looked up or sent, then both go as +17185550142
- [x] Given an email is typed, when the job is sent, then it goes as `customerEmail`; left empty, none is sent. "For the receipt and the review request." shows under it
- [x] Given the phone already has an open job (409 `open_job_exists`), when Create job is pressed, then a warning shows and "Create anyway" sends again with `allowOpenJob` and the same job id
- [x] Given the open job warning, when the phone is changed, then the warning goes and Create job sends without allowOpenJob
- [x] Given job types loaded, when a type is picked from the Job type list, then its custom fields show; a required one left empty blocks sending with "Required"
- [x] Given a type with a price range, when it is picked, then Price shows "$95 to $185" as its placeholder; "$150" is sent as 15000 cents and "abc" shows "Enter an amount like 150 or 150.50."
- [x] Given a typed draft, when the drawer is closed (Cancel or X) and opened again, or the page reloads in the same tab, then the draft shows as it was
- [x] Given the job was created (and given out when asked), when the answer comes back, then the draft is cleared, the drawer closes and the board, calendar and jobs lists are asked again

## Address (B82, B207)

- [x] Given 3 or more typed characters, when typing pauses, then up to 5 suggestions show; picking one fills the address and Create job sends its `placeId`
- [x] Given a picked address, when it is typed over, then no `placeId` is sent
- [x] Given the address service is down (503 `maps_unavailable`), when typing, then no list shows and the typed address can still be sent

## When (B81, kept by the backlog row)

- [x] Given Now (the default), when the job is sent, then no `scheduledAt` is sent
- [x] Given Pick date & time and a business in America/Chicago, when 2026-12-19 14:00 is picked, then `scheduledAt` is 2026-12-19T20:00:00.000Z
- [x] Given a picked time in the past, when Create job is pressed, then no request is sent and "Pick a time later than now" shows

## Who gets it (B79)

- [x] Given `job.assign`, when the drawer opens, then Who gets it shows two choices: Send to free techs (chosen) and Leave unassigned
- [x] Given Send to free techs, when Create job is pressed, then the job is created and then offered (`sendOffers` with no `techIds`: the API picks who is free)
- [x] Given Leave unassigned, when Create job is pressed, then only `createJob` is sent
- [x] Given no tech can take it (409 `no_techs`), when the offer answer comes back, then "The job was created, but no tech is available to take it now." shows with Done, and no second job is made
- [x] Given the job was created but no tech can take it, when the drawer is closed with its X, then the lists are asked again and the next drawer starts empty
- [x] Given the offer did not reach the API, when Try again is pressed, then only the offer is sent again

## States

- [x] Given job types are loading or failed, when the drawer shows, then a loading line or a "Try again" shows instead of the list, and the rest can still be typed
- [x] Given sending fails on the network, when Create job is pressed, then the draft stays and "No connection. Your draft is saved; try again soon." shows

## Permissions (display only; the API checks every call)

- [x] Given no `job.assign`, when the drawer opens, then Who gets it is hidden and only `createJob` is sent
- [x] Given no `customer.view`, when a full phone is typed, then no lookup is asked
- [x] Given businesses A and B, when the drawer opens, then it works in the first business (by id) with `job.create`

## Out of scope

Questions for Edan are marked (Q).

- Length chips (1 h, 1 h 30 min, 2 h, Other): `createJob` has no length field. Waits for B143
- Assign one tech: no route lists techs for a job that is not created yet, and the design shows no
  picker (the phone creates first, then picks). Hidden until a route or a picker design exists
- The free techs' names under Send to free techs ("Dani, Mike and Carlos are free then"):
  `getFreeTechs` needs a created job id
- The Who gets it line "Today 2:00 PM · tech share 35% (business default)": no route reads the
  business default share for `job.assign`; the time is the When field
- Customer search by name ("Search by name or phone, or add new"): `lookupCustomer` finds by phone
  only. The line is left out so it does not promise a name search
- (Q) When: not in the new picture, kept because the row names B81. Where should it sit?
- (Q) Lead source ("Where did they find you?") and I'll take it: in the 2026-12-13 drawer, not in
  the new one, and not named by the row. Removed on web. Do they come back?
- (Q) Price "$180 to $420": built as the type's usual range shown in an empty Price box; one quoted
  price is sent (`quotedPriceCents`). Should a job hold a range?
- (Q) Cancel keeps the draft in the tab, like X. Should Cancel throw the draft away?
- Pick techs, Urgent, Notes, a "Job sent" toast on web, the calendar's Create job button
- Moving the phone's form rules to `@jovi/shared` (B233 changes them now; follow-up)
