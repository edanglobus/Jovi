# Acceptance: Jobs table API (B371)

Sources: [UI] `specs/2026-12-22-0100-ui-shift-v4/shape.md` "Jobs table" and
`design/v4/jobs-table*.png`; [UX] `specs/2026-12-22-0900-ux-review`. Each line becomes one test.
"The table" is `searchJobsTable`. Times are in the business time zone.

## Late [UX]

- [x] Given an accepted job 14 minutes past its start, when the table is read, then `lateSince` is null; at 15 minutes it is the start
- [x] Given a job on the way for 59 minutes, when the table is read, then it is not late; at 60 minutes it is, counted from its start, or from when the tech set off if the start has not come yet
- [x] Given a job on the way, when `jobs.late_since` and `jobs.stuck_since` are read at 59 and 60 minutes, then they agree
- [x] Given a new, offered, arrived, done or canceled job past its start, then `lateSince` is null

## Needs you [UI, UX]

- [x] Given a late job, then `needsYou` is `late`
- [x] Given a new or offered job with no tech, today or on a later day, then `needsYou` is `no_tech`
- [x] Given an arrived job that started before today, then `needsYou` is `not_closed`; one that started today is null
- [x] Given a job on the way for less than 60 minutes that started before today, then `needsYou` is `not_closed`
- [x] Given an accepted job from yesterday, then it is listed once, as `late`
- [x] Given an accepted job from 23:50, when it is read at 00:02, then `needsYou` is null; at 00:05 it is `late`
- [x] Given a done or canceled job, then `needsYou` is null
- [x] Given 23:30 yesterday and 00:30 today in the business time zone, on the same UTC day, then only the first counts as an earlier day

## Rows [UI]

- [x] Given an open job with a quoted price, then `quotedPriceCents` is that price and `amountCents` is null; with no price both are null
- [x] Given a done job with a quoted price, then `amountCents` is what was charged and `quotedPriceCents` is null
- [x] Given an accepted, on the way or arrived job, then `techPhone` is the tech's saved phone, or null when none is saved
- [x] Given a done or canceled job, or one with no tech, then `techPhone` is null
- [x] Given a tech erased from the business, then `techName` and `techPhone` are null
- [x] Given an erased tech who joined the business again, then `techName` and `techPhone` show again
- [x] Given a job at 23:30 local time that is the next day in UTC, then `day` is the local day

## Groups and order [UI, UX]

- [x] Given jobs that need you, then they come first: late, then no tech, then not closed, each by start
- [x] Given a job today that needs you, then it is in the Needs you group only and today's group does not count it
- [x] Given other jobs, then today comes next, then days ahead nearest first, then earlier days newest first, and inside a day the earliest start first
- [x] Given a group longer than the page, then its `jobs` and `totalCents` cover the whole group on both pages
- [x] Given a page, then `groups` lists only the groups with a row on it, in the order of the rows
- [x] Given no matching job, then `items` and `groups` are empty, `nextCursor` is null and the totals are 0

## Totals over the whole filter [UI]

- [x] Given the 8 jobs of the design with Grace Kim's done job counted as paid, then the totals are 8 jobs, $1,530.00 total, $930.00 paid and $600.00 still to do
- [x] Given a limit of 2, then the totals are the same on every page
- [x] Given all pages, then the groups' jobs and money add up to the totals
- [x] Given a canceled job with a quoted price, then it counts as a job and adds no money
- [x] Given an open job with no quoted price, then it counts as a job and adds 0
- [x] Given filters, then `allJobs` is still every job of the business, deleted ones left out

## Filters and pages

- [x] Given each filter of the job search, when the table and `searchJobs` get the same one, then both find the same jobs
- [x] Given `needsYou: true`, then only jobs that need you are listed and counted in the totals
- [x] Given `statuses` or `needsYou`, then `needsYouJobs` does not change; given another filter (dates, tech, text), then it counts only jobs that match it
- [x] Given a list longer than the limit, when every page is read by its cursor, then each job shows once and in order, also when two jobs start at the same moment
- [x] Given a job that turns 15 minutes late after page one, when page two is read, then it stays in its first place and is not listed twice
- [x] Given a broken cursor, or one from `searchJobs`, then the answer is 400 `validation_failed`
- [x] Given a forged cursor with year 0000 or offset +23:59, here or in `searchJobs`, then the answer is 400 `validation_failed`
- [x] Given no `businessId`, then the answer is 400 `validation_failed`

## Permissions

- [x] Given a tech without `job.view_all`, when they read the table, then the answer is 403 `permission_denied` and nothing about any job, their own too
- [x] Given an owner of business A, when they ask for business B, then the answer is 404 `not_found`
- [x] Given a person who owns A and is a tech in B, when they ask for B, then the answer is 403; asking for A never shows or counts a job of B
- [x] Given a cursor from business A, when the owner of B uses it for B, then only jobs of B are listed and counted
- [x] Given a caller who lost `job.view_all` after the token was issued, when they read the table, then the database refuses and the answer is 403
- [x] Given `job.view_all` without `customer.view`, then on other people's jobs `customerName` and `address` are null and a search by customer name, phone, address or notes finds nothing
- [x] Given `job.view_all` without `team.manage`, then `techPhone` is null
- [x] Given a signed-in person at the database, when they call `jobs.jobs_table`, or `jovi_api` calls the inner functions or `identity.member_phone`, then it is refused

## Nothing else changes

- [x] Given the `searchJobs` tests, when they run after the shared filter is moved, then they pass unchanged
- [x] Given a tech, when they call `searchJobs`, then their rows have no quoted price, tech phone or `needsYou`

## Cost

- [x] Given 20 businesses with 500 jobs each, when the table's queries are planned, then `jobs.jobs` is read only through indexes that start with `business_id`, never a full scan

## Out of scope

- Unpaid: the group, the total, the tab and Mark paid (B373). Until then a done job counts as paid
- Today's list, balance on settle-up day and each tech's job now (B375)
- Any web or phone screen (B345, B346, B352), the job panel (B374)
- Questions on a line (no such data yet)
- Quoted prices in `searchJobs`, so also in a tech's own list
