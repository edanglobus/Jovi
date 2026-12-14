# Acceptance: Search and filters on the job list (B24)

Each line becomes one test with the same words. Tests are written before code.
Sources: `reference/v0-acceptance.md` "F8, F10" and "Security and permissions";
`reference/product-spec.md` F10 and 8.6; ADR 0010.

## List

- [ ] Given an owner with jobs, when they search with no filters, then they get their business's live jobs newest start first, `limit` per page, and `nextCursor` reads the next page with no job twice or missing
- [ ] Given the last page, when it is read, then `nextCursor` is null
- [ ] Given a deleted job, when the owner searches, then it is not in the list or the totals
- [ ] Given a done job, when it is listed, then it shows its amount and payment method; a job not done shows null for both
- [ ] Given matching jobs on two pages, when the first page is read, then `totals` counts every matching job and sums the done amounts of every page

## Search

- [ ] Given a customer with phone +15551234567, when the owner searches "1234", then that customer's jobs are found
- [ ] Given a customer with phone +15551234567, when the owner searches "555-12 34", then that customer's jobs are found (only digits count)
- [ ] Given a search of 3 digits, when it runs, then it does not match phones (it may still match names, addresses and notes)
- [ ] Given a customer named "Maria Lopez", when the owner searches "lop", then her jobs are found (case does not matter)
- [ ] Given a job at "2100 Ross Ave", when the owner searches "ross", then the job is found
- [ ] Given a job with notes "gate code at side door", when the owner searches "side door", then the job is found
- [ ] Given a search "50%", when it runs, then `%` is matched as text, not as "anything"

## Filters

- [ ] Given done jobs of two techs paid in cash and card in two months, when the owner filters tech + cash + this month, then only jobs matching all three come back
- [ ] Given jobs in every status, when the owner filters statuses done and canceled, then only those come back
- [ ] Given jobs of two job types, when the owner filters one job type, then only its jobs come back
- [ ] Given jobs of two customers, when the owner filters one customerId, then only that customer's jobs come back
- [ ] Given done jobs of $40, $50, $300 and $301, when the owner filters 5000 to 30000 cents, then only the $50 and $300 jobs come back, and jobs not done never match an amount filter
- [ ] Given jobs starting before, at and after `from`, and at `to`, when the owner filters from and to, then only jobs starting at or after `from` and before `to` come back
- [ ] Given a search and filters together, when they run, then only jobs matching the search and every filter come back

## Errors

- [ ] Given `minAmountCents` above `maxAmountCents`, when searching, then 400 `validation_failed` with path `maxAmountCents`
- [ ] Given `from` not before `to`, when searching, then 400 `validation_failed` with path `to`
- [ ] Given a `q` of 1 character or over 100, an unknown status, or more than 50 tech ids, when searching, then 400 `validation_failed`
- [ ] Given a cursor the API did not make, when searching, then 400 `validation_failed`
- [ ] Given no token, when searching, then 401 `not_signed_in`

## Permissions

- [ ] Given a tech, when they search with no filters, then they get only jobs they hold, never another tech's or one only offered to them
- [ ] Given a tech, when they search another tech's id or a phone of another tech's customer, then they get none of that tech's jobs
- [ ] Given a tech's own job closed less than 24 hours ago, when listed, then it shows the customer name and address; closed 24 hours ago or more, then both are null
- [ ] Given a tech's own job closed 24 hours ago or more, when they search its customer's phone digits, name or its address, then it is not found
- [ ] Given an owner, when they list a job closed long ago, then it shows the customer name and address
- [ ] Given a user of business A, when they search with or without filters, then they never get a job or a total of business B
- [ ] Given a user of business A, when they search with `businessId` of business B, then 404 `not_found`
- [ ] Given a person active in two businesses, when they search with no `businessId`, then jobs of both come in one list and `totals` has one line per business, never added together
- [ ] Given a person active in two businesses, when they search with one `businessId`, then only that business's jobs and totals come back
- [ ] Given a person disabled in business B and active in A, when they search, then no job of B comes back

## Speed

- [ ] Given 10,000 jobs in one business, when the owner searches 4 phone digits, part of a street, part of a name, or tech + cash + this month, then each answer comes in under 1 second

## Out of scope

- Saved filters, area filter, job number, "owed to you", sort options, tech names for chips,
  screens (B25, B27, B101), Excel export (B27), the same filters in analytics. See `shape.md`
