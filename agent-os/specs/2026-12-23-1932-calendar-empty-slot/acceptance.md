# Acceptance: an empty slot on the web Calendar starts New job (B536)

Each line becomes one test with the same words. Source: product-spec F11, B137's acceptance and
`../2026-12-23-0651-calendar-customers/shape.md`.

## Slot (Day)

- [ ] Given Dec 24 in America/New_York and a browser in another time zone, when Mike's 6:00 PM slot is pressed, then New job opens in the calendar's business with 2026-12-24T23:00:00.000Z and Mike
- [ ] Given the day the clocks change, when a 6:00 PM slot is pressed, then New job gets 6:00 PM on the business's clock
- [ ] Given a column, when its slots show, then each is 30 minutes and they fill only the hours on the grid
- [ ] Given it is 2:10 PM today, when Day shows, then 2:00 PM is no slot and 2:30 PM is; at 2:30 PM it is no slot any more
- [ ] Given a day before today, when Day shows, then there are no slots
- [ ] Given Mike's job from 2:15 to 2:45 PM, when Day shows, then his 2:00 and 2:30 are no slots, his 3:00 is, and Dana's 2:00 is
- [ ] Given a press on a job, when it lands, then the job opens and New job does not
- [ ] Given the Needs a tech column, when a slot is pressed, then New job gets the time and no tech

## New job from a slot

- [ ] Given New job opened from Mike's slot, when it shows, then When is Pick a day with that day and time in the business's time zone, Who gets it is One tech with Mike picked, and the button says "Assign to Mike"
- [ ] Given it is sent, when Create job succeeds, then `assignJob` goes for that job with Mike's id, the slot's business and `allowOverlap` false
- [ ] Given the caller's own column, when New job opens, then Me is picked; without `job.accept` All free techs is
- [ ] Given a saved draft with a phone, address, time and tech, when New job opens from a slot, then the slot's time and tech replace the draft's, and the id, phone and address stay
- [ ] Given a saved draft with a tech, when New job opens from a Needs a tech slot, then All free techs is picked; given a draft with Decide later, then it stays
- [ ] Given a saved draft, when New job opens from a slot and is closed with nothing changed, then the saved draft is as it was
- [ ] Given New job was opened from a slot and closed, when the toolbar's New job is pressed, then no slot is filled in
- [ ] Given a time or tech changed after the opening, when the calendar is read again, then the change stays
- [ ] Given the slot's tech is not in the board's answer, when it lands, then nobody is picked and the button says "Pick a tech"
- [ ] Given Mike is busy at the slot after all, when assign answers 409 `tech_busy`, then the Tech busy dialog shows
- [ ] Given New job opened for a customer, when it shows, then it is filled in as before this change

## Week

- [ ] Given Week, when the empty part of a cell is pressed, then that day opens in Day and New job does not open
- [ ] Given Week, when a job or its Move is pressed, then the day does not open

## Keyboard and focus

- [ ] Given Day, when Tab is pressed through it, then no slot and no column is a stop, and a screen reader finds no slot
- [ ] Given New job opened from a slot, when it is closed, then the focus is on that slot's column

## Permissions

- [ ] Given a person without `job.create` in the calendar's business, when Day shows, then there are no slots
- [ ] Given a person with `job.create` and no `job.assign`, when Mike's slot is pressed, then New job gets only the time, shows no Who gets it and sends no assign
- [ ] Given businesses A and B, when a slot of B's calendar is pressed, then New job works in B; given no `job.create` in B, then it opens plain with no slot filled in

## Out of scope

- A day with no jobs has no grid (B504): its New job button stays the plain opening, without the day
- Dragging over a length, slots outside the hours shown, a slot in Week
- Who is free at the slot's time (B499), any API change, the phone
