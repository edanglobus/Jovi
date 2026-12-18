# Acceptance: Settle-ups on the phone (B194)

Each line becomes one test with the same words. Tests are written before code.
Sources: `reference/product-spec.md` F12 ("period settlements with their jobs", "Excel export
(V0) on every ... settlement", "Share via phone share sheet", "Permissions: owner sees all; tech
sees only own jobs, settlements and months", "A closed settlement is locked"), F5 ("Closing a
period writes a settlement"); `reference/v0-acceptance.md` "F9, F12" ("An old settlement opens
read-only", "its totals match the screen") and "Security and permissions". Screens:
`design/mobile/new-settle-ups-job-share-and-give-backs` S.1 to S.3.

## Settle-ups list (API)

- [ ] Given settlements of Dani (Dec 12) and Mike (Dec 12, later) and Dani (Dec 5), when the owner lists settle-ups, then they come newest first: Mike Dec 12, Dani Dec 12, Dani Dec 5
- [ ] Given a settlement of 3 moves over 2 jobs, when listed, then its `jobs` is 2 and `entryCount` 3
- [ ] Given a settlement whose oldest settled move was written Dec 7, when listed, then its `firstMoveAt` is that move's time
- [ ] Given settlements of Dani and Mike, when the owner lists with `techId` Dani, then only Dani's come back and `techs` still has Dani and Mike
- [ ] Given 30 settlements, when listed with limit 25, then 25 come with a `nextCursor`, and the cursor gives the other 5 with `nextCursor` null
- [ ] Given a tech who was deleted, when listed, then their settlements have `techName` null
- [ ] Given no settlement, when listed, then `items` and `techs` are empty

## One settle-up (API)

- [ ] Given a settlement over a $420.00 cash job and a $180.00 card job, when the owner opens it, then `jobs` has both, newest closed first, with number, job type, closed date, payment method and amount
- [ ] Given those jobs with $240.00 of parts the tech paid and tech shares of $400.00 and $279.00, when opened, then `totals` is 2 jobs closed, collected 60000, parts paid back 24000, tech share 67900
- [ ] Given a settlement that settled a job move and a later correction move of the same job, when opened, then the job shows once with its corrected amount
- [ ] Given a settlement closed by the owner Avi, when opened, then `closedByName` is Avi and `settleUp.amountCents` equals the settlement's amount
- [ ] Given any settle-up, when opened, then the answer has no customer name, phone or address
- [ ] Given a settle-up opened, when it is read, then no ledger, settlement, job or audit row is written

## Errors (API)

- [ ] Given a `businessId` that is not a uuid, when settle-ups are listed, then 400 `validation_failed` with path `businessId`
- [ ] Given a broken cursor, when settle-ups are listed, then 400 `validation_failed`
- [ ] Given a `settlementId` that is not a uuid, when one settle-up is opened, then 400 `validation_failed`
- [ ] Given no such settlement in the business, when it is opened, then 404 `not_found`

## Permissions (API)

- [ ] Given the owner, when they list settle-ups, then they get every tech's
- [ ] Given a tech, when they list settle-ups with no `techId`, then they get only their own and `techs` has only them
- [ ] Given a tech, when they list with another tech's `techId`, then they get 404 `not_found`
- [ ] Given a tech, when they open another tech's settle-up, then they get 404 `not_found`
- [ ] Given a tech, when they open their own settle-up, then they get it
- [ ] Given a dispatcher (no `balance.view_own`), when they list or open settle-ups, then they get 403 `permission_denied`
- [ ] Given the owner of business A, when they list settle-ups of business B or open a settlement of business B, then they get 404 `not_found`
- [ ] Given an owner whose `balance.view_all` was removed after the token, when they open another tech's settle-up, then they get 404 `not_found`

## Settle-ups screen (phone)

- [ ] Given settle-ups closed in December and November, when the owner opens Settle-ups, then they show under "December · 3 settle-ups" and "November · 2 settle-ups", newest first
- [ ] Given a settle-up with `firstMoveAt` Dec 7 and `closedAt` Dec 13 in the business time zone, when shown, then its period reads "Dec 7–13"; Nov 30 to Dec 6 reads "Nov 30–Dec 6"
- [ ] Given a settle-up with `amountCents` -41650 for Dani, when shown, then the row reads "$416.50" and "Dani paid you"
- [ ] Given a settle-up with `amountCents` 6300 for Carlos, when shown, then the row reads "$63.00" and "You paid Carlos"
- [ ] Given a settle-up with `amountCents` 0, when shown, then the row reads "All settled"
- [ ] Given a settle-up of a deleted tech, when shown, then the name reads "Former tech"
- [ ] Given the chips "All techs", Dani, Mike, when the owner taps Dani, then only Dani's settle-ups show and Dani's chip is selected
- [ ] Given no settle-up, when the owner opens Settle-ups, then "No settle-ups yet" and "When you close a week with a tech on Balances, it shows here with its jobs." show, with no button
- [ ] Given more pages, when the owner scrolls to the end, then the next page loads under the same month groups
- [ ] Given the list is loading, fails or is offline, then the shared loading, error (with retry) and offline states show
- [ ] Given an owner (holds `balance.view_all`), when they open the Money tab, then a Settle-ups link shows and opens Settle-ups; a tech does not see it

## One settle-up screen (phone)

- [ ] Given Dani's settle-up closed Fri, Dec 12 by Avi, when opened, then the header reads "Closed Fri, Dec 12 by Avi", "Dani · Dec 7–13" and "Dani paid you $416.50"
- [ ] Given its totals, when opened, then the card shows Jobs closed, Collected, Parts paid back, "Dani's share" and "Dani paid you" with the answer's numbers
- [ ] Given 9 jobs, when opened, then "9 jobs", the first 2 job rows and "7 more jobs" show; tapping it shows all 9
- [ ] Given a job row "#1043 · Water heater repair", "Fri, Dec 12 · cash", "$420.00", when tapped, then the job's read-only screen opens
- [ ] Given the owner taps "Export this settle-up", when the export answers, then the file is written and the share sheet opens with the Excel mime type
- [ ] Given the export fails or the phone is offline, when tapped, then the existing export error words show and the button can be tapped again
- [ ] Given the screen, then nothing on it can change the settle-up (read-only)

## Out of scope

- "in cash" in "Dani paid you $416.50 in cash": the settlement stores no payment method (question for Edan)
- The tech's "My settle-ups" screen (earnings design, B195 and later)
- Settle-up weekday and a calendar-week label (B195)
- Web settle-ups; changes to `listSettlements`, `getSettlement` or `exportSettlement`
