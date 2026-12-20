# Acceptance: Web calendar blocks show price and offered to N (B264)

Sources: backlog B264; B228 spec `../2026-12-18-1930-calendar-assign-header` (Out of scope); the
approved design `design/web/calendar-week-and-assign/` (Assign tech / Drawer `188:9350` Day
blocks "Sunset Park · $120", "Bay Ridge · offered to 2"; Week / Default `188:9141`); B121 board
rule; B23 calendar spec `../2026-12-14-2030-calendar`. API lines are SQL tests of `jobs.calendar`
(`supabase/tests/calendar_price.sql`) and route tests (`calendar.routes.test.ts`); web lines are
node tests of `calendar.ts` (`calendar.test.ts`) or render the page with a fake `getApi`
(`calendar-page.dom.test.tsx`).

## Calendar answer (API)

- [ ] C1. Given a `new` job quoted $120, when the owner asks the calendar, then the job reads quotedPriceCents 12000 and offeredTo 0
- [ ] C2. Given an `offered` job with 2 open offers, when the owner asks the calendar, then the job reads offeredTo 2
- [ ] C3. Given an `offered` job whose offers were declined or ended but one, when the calendar is asked, then offeredTo counts only the open offer (1)
- [ ] C4. Given an `accepted`, `on_the_way` or `done` job, when the calendar is asked, then offeredTo is 0
- [ ] C5. Given a job with no quoted price, when the calendar is asked, then quotedPriceCents is null
- [ ] C6. Given the calendar answer, when it is read, then each job still carries no phone, customer or paid amount (only the two new fields are added)

## Day block line (web)

- [ ] D1. Given an `accepted` Day block at "Sunset Park" quoted 12000, when the Day grid shows, then its second line reads "Sunset Park · $120"
- [ ] D2. Given a block quoted 12550, when it shows, then the line reads "Sunset Park · $125.50"
- [ ] D3. Given an `offered` block at "Bay Ridge" with offeredTo 2 and quoted 9500, when it shows, then the line reads "Bay Ridge · offered to 2" (no price)
- [ ] D4. Given an `offered` block with offeredTo 0 and quoted 9500, when it shows, then the line reads "Bay Ridge · $95"
- [ ] D5. Given a block with no quoted price and offeredTo 0, when it shows, then the line reads the address alone, as before
- [ ] D6. Given the Week view, when its blocks show, then their line stays "Mike · 9:30" (no price)

## Permissions

- [ ] P1. Given a person without `job.view_all` (a tech), when they ask the calendar, then they get 403 and no price or offer count
- [ ] P2. Given a member of business B, when they ask the calendar of business A with A's id, then they get 404 and no price
- [ ] P3. Given business A's calendar, when it is read, then no job, price or offer count of business B is in it

## Out of scope

- The design's short area name ("Sunset Park" from a full address): needs an address split
- Other Day block lines in the design: customer name ("7th Ave · Maria Lopez"), ETA ("12 min
  away"); they need `customer.view` and live location rules
- Price on Week blocks (the design shows none) and on the phone's calendar
- The design's "Unassigned" status word and "J-" number prefix (B228 decisions stand)
