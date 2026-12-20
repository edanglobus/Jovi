# Acceptance: Web calendar assign drawer header (B228)

Sources: backlog B228; B147 spec `../2026-12-15-2050-web-calendar-assign/` (Out of scope); the
approved design `design/web/calendar-week-and-assign/` (Assign tech / Drawer `188:9350`, Move to
another tech / Drawer `188:9768`); product spec 8.6 (customer contact needs `customer.view`); B121
board rule (`../2026-12-15-1150-board-row-details`), B185 job number. API lines are SQL or repo
tests of `jobs.free_techs` and route tests; web lines are node tests of `assign.ts` or render
the drawer with a fake `getApi`. Examples use the design's frames.

## Free-techs answer (API)

- [ ] Given job #1852 for customer Jordan Patel, quoted $95, offered to 2 techs, when an owner with `job.assign` and `customer.view` asks its free techs, then the answer's `job` reads number 1852, customerName "Jordan Patel", quotedPriceCents 9500 and offeredTo 2
- [ ] Given a job with status `new`, `accepted` or `on_the_way` (no open offer), when its free techs are asked, then `job.offeredTo` is 0
- [ ] Given an `offered` job whose offers were all declined or ended, when its free techs are asked, then `job.offeredTo` counts only the open offers
- [ ] Given a job with no quoted price, when its free techs are asked, then `job.quotedPriceCents` is null
- [ ] Given a caller with `job.assign` but not `customer.view`, when they ask free techs, then `job.customerName` is null and the rest of the answer is the same
- [ ] Given a job whose customer was erased or has no saved name, when its free techs are asked, then `job.customerName` is null
- [ ] Given the answer, when it is read, then `job` carries only number, customerName, quotedPriceCents and offeredTo (no phone, address or notes)

## Drawer header (web)

- [ ] Given the assign drawer of `offered` job #11852 offered to 2, when the free techs answer lands, then the line above the title reads "#11852 · Offered · offered to 2"
- [ ] Given the assign drawer of a `new` job #11853 (offeredTo 0), when the answer lands, then the line reads "#11853 · New"
- [ ] Given the move drawer of `accepted` job #11838 held by Dani, when the answer lands, then the line reads "#11838 · Accepted · Dani"
- [ ] Given the free techs answer is loading or failed, when the drawer shows, then the line reads the status alone, as before

## Customer row (web)

- [ ] Given customerName "Jordan Patel" and quotedPriceCents 9500, when the drawer shows, then a Customer row under Where reads "Jordan Patel · $95 quoted"
- [ ] Given quotedPriceCents 12550, when the row shows, then the price reads "$125.50 quoted"
- [ ] Given a customer name and no quoted price, when the drawer shows, then the Customer row reads the name only
- [ ] Given no customer name and quotedPriceCents 30000, when the drawer shows, then the Customer row reads "$300 quoted"
- [ ] Given no customer name and no quoted price, or the answer is loading or failed, when the drawer shows, then no Customer row shows

## Permissions

- [ ] Given a caller without `job.assign`, when they ask free techs, then they get 403 (B145) and no job number, customer or price
- [ ] Given the shown business is A, when the drawer reads the header, then it comes from the free techs call with business A's id; a 403 or 404 shows no number, customer or price
- [ ] Given a member of business B, when they ask free techs of a job of business A with A's id, then they get 404

## Out of scope

- Price and "offered to N" on the calendar blocks themselves (the design's block subtitles): the
  item is the drawer; a follow-up row if wanted
- The design's status words "Unassigned" and "Scheduled": the drawer keeps B147's status labels
- The design's "J-" number prefix: the app shows `#1852` everywhere (B185)
- Offered techs' names (B255 does that in the job drawer, not here)
