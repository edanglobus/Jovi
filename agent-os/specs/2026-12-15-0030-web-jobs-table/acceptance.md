# Acceptance: Web jobs table (B101, W3)

Source: product spec F10 (one search bar, filter chips, server paging, 250 ms debounce),
`reference/v0-acceptance.md` "F8, F10" (4 phone digits, part of a name or street find results;
combined filters return only jobs matching all), the approved designs
`design/web/03-jobs-and-customers-owner-and-dispatcher/` (Jobs list and its states),
`design/web/jobs-and-customers/` (job drawer) and `design/mobile/search-and-filters-shared/`
(filter groups), and ADR 0016. Logic in plain `.ts` tested in node; the page with
`renderToString`; Drawer focus in a `*.dom.test.tsx`.

## Table (design 03 Jobs list)

- [ ] Given a search answer with one done job (Drain cleaning, 5925 Belmont Ave, Alexandra Montgomery-Williams, tech Naomi, $245.00), when the page shows, then its row reads the job type with the address under it, the customer, the tech, the Done pill and "$245.00"
- [ ] Given a job no one has taken, when its row shows, then the Technician cell reads "No technician assigned" and Total reads "—"
- [ ] Given a job whose customer name and address are null (hidden by the API), when its row shows, then both read "—"
- [ ] Given a job starting 2026-12-16 03:30 UTC in a business in America/Chicago, when its row shows, then the start reads "Dec 15, 9:30 PM", whatever the browser's time zone
- [ ] Given an urgent job, when its row shows, then it carries the urgent mark
- [ ] Given totals of 12 jobs and $2,980.00 done, when the page shows, then the count reads "12 jobs · $2,980.00 total"
- [ ] Given the `/jobs` route, when it renders, then it shows the jobs page, not "Coming soon"

## Search (v0-acceptance F10, product spec F10)

- [ ] Given the owner types "5551", when 250 ms pass with no other key, then the search is asked once with `q` "5551"
- [ ] Given the owner types "Belm" then "Belmont" within 250 ms, when the debounce ends, then only `q` "Belmont" is asked
- [ ] Given the search box holds " a " (one character after trimming), when the search is asked, then it has no `q`
- [ ] Given a search text, when the page asks, then the text is in the POST body and never in the page URL

## Quick views and filters (design 03, shared filter sheet)

- [ ] Given the page opens, when the first search is asked, then it has `businessId`, `limit` 25 and no status filter, and All jobs is the active view
- [ ] Given the owner picks Needs dispatch, In progress or Paid, when the search is asked, then `statuses` is `new, offered` / `accepted, on_the_way, arrived` / `done`
- [ ] Given the owner picks Status Open, when the search is asked, then `statuses` is `new, offered, accepted, on_the_way, arrived` and no quick view is active
- [ ] Given the owner picks tech Dani, Payment Cash and Date This month together, when the search is asked, then the body holds `techIds` [Dani], `paymentMethods` [cash] and `from`/`to` of the month, all in one request
- [ ] Given today is 2026-12-15 in America/Chicago, when Date This week is picked, then `from` is 2026-12-14T06:00:00Z and `to` is 2026-12-21T06:00:00Z
- [ ] Given today is 2026-12-15 in America/Chicago, when Today, This month or Last month is picked, then `from`/`to` are 2026-12-15T06:00Z to 2026-12-16T06:00Z, 2026-12-01T06:00Z to 2027-01-01T06:00Z, 2026-11-01T05:00Z to 2026-12-01T06:00Z
- [ ] Given a date filter is on, when the chip row shows, then a chip with its name and × shows, and × removes the date filter
- [ ] Given the calendar answers techs Carlos and Dani, when the filter drawer opens, then the Technician group lists Carlos and Dani
- [ ] Given the Status, Technician or More filters chip, when the owner presses it, then the Filter jobs drawer opens with Date, Status, Technician and Payment groups
- [ ] Given filters are on, when the owner presses Reset, then every filter and the quick view go back to All jobs; given totals of 23, the drawer button reads "Show 23 jobs" and closes the drawer

## Paging (design 03 footer)

- [ ] Given totals of 40 jobs and a first page of 25 with a next cursor, when the footer shows, then it reads "Showing 1–25 of 40 jobs", back is off and ahead is on
- [ ] Given the owner presses ahead, when the next page is asked, then it carries the last answer's cursor; then the footer reads "Showing 26–40 of 40 jobs", ahead is off, and back asks page one again
- [ ] Given the owner is on page two, when a filter or the search text changes, then page one is asked (no cursor)

## Job drawer (design jobs-and-customers, details open)

- [ ] Given the table, when the owner clicks a row or presses Enter on it, then the job drawer opens with the job type as title, the status pill, the start in the business time zone, customer name and address, and the tech (or "No technician assigned"), and the row shows selected
- [ ] Given a done job, when its drawer shows, then it shows the amount, the payment method and the closed time
- [ ] Given the drawer is open, when the owner presses Esc or ×, then it closes and focus goes back to the row (DOM test)

## States (design 03 Loading, Error, Empty, Offline)

- [ ] Given the list is loading with nothing held, when the page shows, then "Loading jobs list…" and skeleton rows show
- [ ] Given the search failed, when the page shows, then "Jobs couldn't load" shows with its body and Try again, and Try again asks again
- [ ] Given a search or filter is on and no job matches, when the page shows, then "No jobs match these filters" shows with its body and Clear filters, and Clear filters asks with no filters
- [ ] Given no filter or search is on and the business has no job, when the page shows, then "No jobs match these filters" shows without Clear filters
- [ ] Given a list was held, when the browser is offline or the API answers `service_unavailable`, then the offline banner shows above the held list
- [ ] Given a list was held, when a reload fails with another code while online, then a "Couldn't refresh" banner shows above the held list

## Permissions (display only; the API decides)

- [ ] Given a person with `job.view_all` in two businesses, when the page opens, then it asks the search and the calendar with the first business by id
- [ ] Given a person with no business giving `job.view_all`, when the page shows, then "No access to jobs" shows and nothing is asked
- [ ] Given the search answers 403 or 404, when the page shows, then the held list no longer shows and the error state shows

## Out of scope

- New job drawer (split; proposed row W3b), 03 Job detail page (needs an owner job detail route; proposed rows), drawer actions (B108, B109, B147, B85, B25, B105, B124)
- Job ID column and job number, row selection and bulk assign, Export CSV (B27), Save view, custom date, amount and job type filters, area (B62), column sort, unassigned count, shortcuts row
- Details and reasons: `shape.md` "Out of scope"
