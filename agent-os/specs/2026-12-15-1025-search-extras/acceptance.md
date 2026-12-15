# Acceptance: Search extras on the phone Jobs tab (B153)

Each line becomes one test with the same words. Tests are written before code.
Sources: `reference/product-spec.md` F10 ("Filter chips (status, tech, ... payment method ...)",
"Saved filters", "250 ms debounce", "saved filters are data per business");
`reference/v0-acceptance.md` "F8, F10" and "Security and permissions".

## Saved filters (API)

- [ ] Given a member with no saved sets, when they save "Dani · cash" with a tech and cash, then they get 200 with the set, and listing answers it
- [ ] Given a saved set "Dani · cash", when the same person saves "dani · CASH" with other filters, then the one set is replaced (same id, new filters and `updatedAt`), not added
- [ ] Given a saved set, when the same save is sent again, then the answer is the same set
- [ ] Given three saved sets, when they are listed, then the last changed comes first
- [ ] Given 20 saved sets, when a 21st new name is saved, then 422 `too_many_saved_filters` and nothing is saved; saving one of the 20 names again still works
- [ ] Given a save with no filter picked, when it is sent, then 400 `validation_failed`
- [ ] Given a save with an empty or 61-character name, or a date range not in the list, when it is sent, then 400 `validation_failed`
- [ ] Given a saved "this_week" set, when it is listed, then the date stays "this_week" (no fixed dates are stored)

## Saved filters (permissions)

- [ ] Given no token, when listing or saving, then 401 `not_signed_in`
- [ ] Given a user of business A, when they list or save with `businessId` of business B, then 404 `not_found`
- [ ] Given two members of one business with saved sets, when each lists, then each gets only their own sets
- [ ] Given a person with sets in businesses A and B, when they list A, then only A's sets come back
- [ ] Given a tech, when they save a set, then it works (every member may save)
- [ ] Given a person disabled in a business, when they list or save there, then 404 `not_found`
- [ ] Given the database as another person of the same business, when they read `jobs.saved_filters`, then they see none of the first person's rows

## Jobs tab list (phone)

- [ ] Given the Jobs tab, when it opens, then it asks `searchJobs` for the business with no filters, and shows "N jobs" and "$X total" from that business's totals
- [ ] Given typing in the search box, when 250 ms pass with no more typing, then the list asks with `q`; under 2 characters it asks without `q`
- [ ] Given a done job, when its row shows, then it shows "Job type · #number", "Customer · Mon d" and the amount; a job not done shows no amount
- [ ] Given a job whose customer name is hidden, when its row shows, then the second line shows the tech name and the date
- [ ] Given a page with `nextCursor`, when the list is scrolled to the end, then the next page is asked with that cursor

## Filter sheet (phone)

- [ ] Given an owner, when the sheet opens, then the Technician group lists the tech names from the calendar of today
- [ ] Given a tech, when the sheet opens, then there is no Technician group
- [ ] Given picks Dani, Cash and this month, when Show is pressed, then the list asks with `techIds` [Dani], `paymentMethods` [cash], and `from`/`to` of this month in the business time zone
- [ ] Given "This week" or "Last month", when picked, then `from`/`to` are that week (Monday start) or that month in the business time zone
- [ ] Given picks, when the sheet shows, then the button reads "Show N jobs" from a `limit: 1` search with those picks
- [ ] Given three groups picked, when the list shows, then the chip reads "Filters · 3" and one chip per pick follows ("November", "Dani", "Cash")
- [ ] Given picks, when Reset is pressed, then every group is cleared

## Save as (phone)

- [ ] Given picks Dani and Cash, when the sheet shows, then the toggle reads `Save as "Dani · cash"`
- [ ] Given no pick, when the sheet shows, then there is no save toggle
- [ ] Given the toggle on, when Show is pressed, then `saveFilters` is sent with that name and the picks (date as `this_month`, not fixed dates), and the filters apply
- [ ] Given picks equal to a saved set, when the sheet shows, then the toggle is on and Show sends no save
- [ ] Given a save answered 422, when Show is pressed, then the sheet says "You keep 20 saved filters already" and the filters still apply

## States (phone)

- [ ] Given the list loading, when it shows, then "Loading filtered jobs…" shows
- [ ] Given no job matches, when the list shows, then "No jobs match" and Clear filters show; Clear filters clears picks and search
- [ ] Given the search fails, when it shows, then "Filtered jobs couldn't load" and Try again show; Try again asks again
- [ ] Given no connection, when it shows, then "You're offline" and Check connection show

## Out of scope

- Picking a saved set (bookmark button: no design), "owed to you" (needs-edan), area filter,
  amount slider, custom date, Search everything, delete or rename a saved set, filters in
  insights, month detail tech chips. See `shape.md`
