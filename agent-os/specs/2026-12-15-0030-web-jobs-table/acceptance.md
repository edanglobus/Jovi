# Acceptance: Web jobs table (B101, W3)

Source: product spec F10 (one search bar, filter chips, server paging, 250 ms debounce),
`reference/v0-acceptance.md` "F8, F10" (4 phone digits, part of a name or street find results;
combined filters return only jobs matching all), the approved designs
`design/web/03-jobs-and-customers-owner-and-dispatcher/` (Jobs list and its states),
`design/web/jobs-and-customers/` (job drawer) and `design/mobile/search-and-filters-shared/`
(filter groups), and ADR 0016. Logic in plain `.ts` tested in node; the page with
`renderToString`; Drawer focus in a `*.dom.test.tsx`.

## Table (design 03 Jobs list)

- [x] Given a search answer with one done job (Drain cleaning, 5925 Belmont Ave, Alexandra Montgomery-Williams, tech Naomi, $245.00), when the page shows, then its row reads the job type with the address under it, the customer, the tech, the Done pill and "$245.00"
- [x] Given a job no one has taken, when its row shows, then the Technician cell reads "No technician assigned" and Total reads "—"
- [x] Given a job whose customer name and address are null (hidden by the API), when its row shows, then both read "—"
- [x] Given a job starting 2026-12-16 03:30 UTC in a business in America/Chicago, when its row shows, then the start reads "Dec 15, 9:30 PM", whatever the browser's time zone
- [x] Given an urgent job, when its row shows, then it carries the urgent mark
- [x] Given totals of 12 jobs and $2,980.00 done, when the page shows, then the count reads "12 jobs · $2,980.00 total"
- [x] Given a long customer name or address, when its row shows, then it stays on one line cut with "…" (03 Long content)
- [x] Given the `/jobs` route, when it renders, then it shows the jobs page, not "Coming soon"

## Search (v0-acceptance F10, product spec F10)

- [x] Given the owner types "5551", when 250 ms pass with no other key, then the search is asked once with `q` "5551"
- [x] Given the owner types "Belm" then "Belmont" within 250 ms, when the debounce ends, then only `q` "Belmont" is asked
- [x] Given the search box holds " a " (one character after trimming), when the search is asked, then it has no `q`
- [x] Given a search text, when the page asks, then the text is in the POST body and never in the page URL

## Quick views and filters (design 03, shared filter sheet)

- [x] Given the page opens, when the first search is asked, then it has `businessId`, `limit` 25 and no status filter, and All jobs is the active view
- [x] Given the owner picks Needs dispatch, In progress or Paid, when the search is asked, then `statuses` is `new, offered` / `accepted, on_the_way, arrived` / `done`
- [x] Given the owner picks Status Open, when the search is asked, then `statuses` is `new, offered, accepted, on_the_way, arrived` and no quick view is active
- [x] Given the owner picks tech Dani, Payment Cash and Date This month together, when the search is asked, then the body holds `techIds` [Dani], `paymentMethods` [cash] and `from`/`to` of the month, all in one request
- [x] Given today is 2026-12-15 in America/Chicago, when Date This week is picked, then `from` is 2026-12-14T06:00:00Z and `to` is 2026-12-21T06:00:00Z
- [x] Given today is 2026-12-15 in America/Chicago, when This month or Last month is picked, then `from`/`to` are 2026-12-01T06:00Z to 2027-01-01T06:00Z, 2026-11-01T05:00Z to 2026-12-01T06:00Z, and no Today choice shows (not in the shared filter sheet)
- [x] Given 11 PM Monday in Chicago (Tuesday in UTC), when This week is asked, then it is Chicago's week (node test of `dateRange`, also New York and a month edge)
- [x] Given the Status choice or a tech is picked, when the chip row shows, then the Status or Technician chip shows as on
- [x] Given no filter is on and the search box holds one character (never sent), when nothing matches, then Clear filters does not show (`filtersOn` uses the sent search text)
- [x] Given a date filter is on, when the chip row shows, then a chip with its name and × shows, and × removes the date filter
- [x] Given the calendar answers techs Carlos and Dani, when the filter drawer opens, then the Technician group lists Carlos and Dani
- [x] Given the Status, Technician or More filters chip, when the owner presses it, then the Filter jobs drawer opens with Date, Status, Technician and Payment groups
- [x] Given filters are on, when the owner presses Reset, then every filter and the quick view go back to All jobs; given totals of 23, the drawer button reads "Show 23 jobs" and closes the drawer

## Paging (design 03 footer)

- [x] Given totals of 40 jobs and a first page of 25 with a next cursor, when the footer shows, then it reads "Showing 1–25 of 40 jobs", back is off and ahead is on
- [x] Given the owner presses ahead, when the next page is asked, then it carries the last answer's cursor; then the footer reads "Showing 26–40 of 40 jobs", ahead is off, and back asks page one again
- [x] Given the owner is on page two, when a filter or the search text changes, then page one is asked (no cursor)

## Job drawer (design jobs-and-customers, details open)

- [x] Given the table, when the owner clicks a row or presses Enter on it, then the job drawer opens with the job type as title, the status pill, the start in the business time zone, customer name and address, and the tech (or "No technician assigned"), and the row shows selected
- [x] Given a done job, when its drawer shows, then it shows the amount, the payment method and the closed time
- [x] Given the drawer is open, when the owner presses Esc or ×, then it closes and focus goes back to the row (DOM test)

## States (design 03 Loading, Error, Empty, Offline)

- [x] Given the list is loading with nothing held, when the page shows, then "Loading jobs list…" and skeleton rows show
- [x] Given the search failed, when the page shows, then "Jobs couldn't load" shows with its body and Try again, and Try again asks again
- [x] Given a search or filter is on and no job matches, when the page shows, then "No jobs match these filters" shows with its body and Clear filters, and Clear filters asks with no filters
- [x] Given no filter or search is on and the business has no job, when the page shows, then "No jobs match these filters" shows without Clear filters
- [x] Given the calendar (business time zone) has not answered, when the page shows, then it shows loading and asks no search, so no date uses the browser's midnights
- [x] Given the calendar failed, when the page shows, then the error state shows with Try again, which asks the calendar again and then the search
- [x] Given a list was held, when the browser is offline or the API answers `service_unavailable`, then the offline banner shows above the held list
- [x] Given a list was held, when a reload fails with another code while online, then a "Couldn't refresh" banner shows above the held list

## Permissions (display only; the API decides)

- [x] Given a person with `job.view_all` in two businesses, when the page opens, then it asks the search and the calendar with the first business by id
- [x] Given a person with no business giving `job.view_all`, when the page shows, then "No access to jobs" shows and nothing is asked
- [x] Given business A's rows are shown, when the business in view changes to B, then A's rows are not kept while B's search loads
- [x] Given the search answers 403 or 404, when the page shows, then the held list no longer shows and the error state shows

## Out of scope

- New job drawer (split; proposed row W3b), 03 Job detail page (needs an owner job detail route; proposed rows), drawer actions (B108, B109, B147, B85, B25, B105, B124)
- Job ID column and job number, row selection and bulk assign, Export CSV (B27), Save view, custom date, amount and job type filters, area (B62), column sort, unassigned count, shortcuts row
- Filters in the URL (deferred with saved views, issue #183), "owed to you" header (Money, B102), Today date choice (not in the approved filter sheet)
- Details and reasons: `shape.md` "Out of scope"
