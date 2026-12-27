# Acceptance: Customers on web (B105, W6)

Each line becomes one test with the same words. Tests are written before code.
Sources: `reference/product-spec.md` F8 (past jobs and amounts by `customer_id`), F10 (one search
bar, 250 ms debounce, server paging) and 8.6 (who sees customer details);
`reference/v0-acceptance.md` "F8, F10" and "Security and permissions"; ADR 0010 (money per
business). Design: `design/web/new-customers-owner-and-dispatcher/`. Contract and plan:
`shape.md`. Web logic in plain `.ts` tested in node, the page with `renderToString`, Drawer focus
in a `*.dom.test.tsx`.

## List item: address and last job (`searchCustomers`, contract change)

- [ ] Given a customer whose last address is "2100 Ross Ave", when the owner lists customers, then the row's `lastAddress` is "2100 Ross Ave"; a customer with no saved address has `lastAddress` null
- [ ] Given a customer with a done job starting Dec 11 (Lockout) and a canceled job starting Dec 15 (Rekey), when listed, then `lastJob` is the Dec 11 start with `jobType` "Lockout" (B891)
- [ ] Given a customer whose newest job is deleted, when listed, then `lastJob` is their newest live job; with no live job, then `lastJob` is null
- [ ] Given a person with customer.view in A and B and one customer in each with jobs, when they list with no `businessId`, then each row's `lastJob` comes from its own business only
- [ ] Given the change, when the contract is read, then `searchCustomers` path, access, body and errors are unchanged and `openapi.yaml` matches it
- [ ] Given 10,000 customers in one business, when the owner searches 4 phone digits or part of a name, then the answer with `lastAddress` and `lastJob` comes in under 1 second

## Table (design Customers list, Default and Long content)

- [ ] Given an answer row (Maria Gonzalez-Whitfield, +17185550142, 412 7th Ave, last job Dec 11 Lockout, 6 jobs, 124000 cents), when the page shows, then the row reads the name, "(718) 555-0142", "412 7th Ave", "Dec 11 · Lockout", "6" and "$1,240.00"
- [ ] Given a last job starting 2026-12-16 03:30 UTC in a business in America/Chicago, when its row shows, then the date reads "Dec 15", whatever the browser's time zone
- [ ] Given a customer with no name, no address, no job and 0 cents, when their row shows, then it reads "No name", "—", "—", "0" and "$0.00"
- [ ] Given a long name or address, when its row shows, then it stays on one line cut with "…" and its full text is in the cell's title
- [ ] Given an answer `total` of 412, when the page shows, then the subtitle reads "412 customers"
- [ ] Given the `/customers` route, when it renders, then it shows the customers page, not "Coming soon"

## Search (v0-acceptance F8, F10; product spec F10)

- [ ] Given the owner types "5551", when 250 ms pass with no other key, then customers are asked once with `q` "5551"
- [ ] Given the owner types "Ros" then "Ross" within 250 ms, when the debounce ends, then only `q` "Ross" is asked
- [ ] Given the search box holds " a " (one character after trimming), when customers are asked, then the body has no `q`
- [ ] Given a search text, when the page asks, then the text is in the POST body and never in the page URL
- [ ] Given the owner is on page 2, when the search text changes, then page one is asked (no cursor)

## Paging

- [ ] Given a first page of 25 with `nextCursor` and `total` 40, when the page shows, then the footer reads "Showing 1–25 of 40 customers", ahead is on and back is off
- [ ] Given the owner goes ahead, when the next page shows, then it is asked with the answer's `nextCursor` and the footer reads "Showing 26–40 of 40 customers" with ahead off; back asks page one again

## Customer drawer (design Customer detail)

- [ ] Given a row is clicked or Enter is pressed on it, when the drawer opens, then its title is the customer's name and its line reads "(718) 555-0199 · 88 Bay Ridge Pkwy"; the row is selected
- [ ] Given the drawer opens, when jobs are asked, then `searchJobs` gets the page's `businessId` and the row's `customerId`
- [ ] Given `searchJobs` totals of 3 jobs and 136650 cents, when the drawer shows, then the card reads "Total spent", "$1,366.50" and "3 jobs"
- [ ] Given a done job (Water heater repair, Dec 17, tech Dani, 97150 cents) and an open job with no tech, when the drawer shows, then the rows read "Water heater repair", "Dec 17 · Dani · $971.50" with the Done pill, and the open job's job type, "Dec 18 · No technician" with its status pill
- [ ] Given the jobs answer has a `nextCursor`, when the owner presses "Show more jobs", then the next page is added under the first; with no `nextCursor` the button is not shown
- [ ] Given the jobs fail to load, when the drawer shows, then an error with Try again shows in the drawer, and loading shows while they load
- [ ] Given the first jobs page showed and "Show more jobs" fails, when the answer comes, then the first page stays, "More jobs couldn't load" shows with Try again, and Try again asks the same cursor again
- [ ] Given the drawer is open, when Esc or × is pressed, then it closes and focus goes back to the row

## States (design Customers list Empty)

- [ ] Given no customers and no search, when the page shows, then "No customers yet" and "New callers are added when you create their first job." show
- [ ] Given a search "(718) 555-01" with no match, when the page shows, then "No customer matches “(718) 555-01”" and "Try the full number or a street name. New callers are added when you create their first job." show
- [ ] Given the list fails to load, when the page shows, then "Customers couldn't load" with Try again shows, and loading shows while it (or the business time zone) loads
- [ ] Given the browser goes offline with a list shown, when the page shows, then the offline banner shows over the held list

## Permissions (8.6, v0-acceptance Security and permissions)

- [ ] Given a person with customer.view and job.view_all in business B only, when the page asks, then every request carries `businessId` B
- [ ] Given a tech (no customer.view), when they open `/customers`, then "No access to customers" shows and nothing is asked
- [ ] Given the page shows business A's list, when the chosen business changes to B, then A's held rows are never shown while B's load
- [ ] Given a user of business A, when they list customers with `businessId` A, then no row and no `lastJob` of business B comes back (API)

## Out of scope

- Owes (header count, chip, card, subline, Owes/Paid pills) and Possible duplicates (chip,
  subline, drawer banner, Merge duplicates modal): needs-edan issue #206
- No phone and Commercial chips, Residential / Commercial / sites sublines, email, "New
  customer", drawer "Edit", "New job for Tom" (B84), job numbers (B155), job notes, opening a job
  from the drawer, sort by column, several businesses in one table. See `shape.md`
