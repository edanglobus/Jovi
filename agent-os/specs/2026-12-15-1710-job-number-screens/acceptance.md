# Acceptance: Job number on screens (B186)

Each line becomes one test with the same words. Tests are written before code.
Sources: backlog B186; `reference/product-spec.md` F10 (job number); issue #150 decision (`#1042`,
running number per business); approved designs in `design/` (listed per line). Designs that show
`J-1849` use `#1849` (issue #150). The answers already carry `number` (B121, B155, B185).

## Web: jobs table and drawer (`design/web/jobs-and-customers`, Jobs table / Details open)

- [x] Given a jobs page with job 1043, when the table shows, then the first column "Job" shows "#1043"
- [x] Given job 1043 of type "Water heater repair", when its drawer opens, then the title is "Water heater repair · #1043"

## Web: dashboard (`design/web/dashboard`, Dashboard / Default)

- [x] Given a board job 1043 with no tech yet, when "Needs your attention" shows it, then its title is "Water heater repair · #1043"
- [x] Given a board job 1042 in the team jobs table, when it shows, then its job cell title is "AC service call · #1042"

## Web: customer drawer (`design/web/new-customers-owner-and-dispatcher`, Customer detail drawer)

- [x] Given a customer with job 1851 of type "Water heater repair", when the drawer lists their jobs, then the row title is "#1851 · Water heater repair"

## Phone: history month detail (`design/mobile/owner-companion-history-and-export`, Month detail)

- [x] Given a closed job 1042 of type "AC service call", when the month detail lists it, then the row title is "AC service call · #1042"

## Phone: customer card (`design/mobile/new-owner-phone-dashboard-and-customers`, Customer detail)

- [x] Given a customer job 1851 on Dec 17 done by Dani, when the customer card lists it, then the row subtitle is "#1851 · Dec 17, 2026 · Dani" (the card keeps its date format)
- [x] Given a customer job 1851 with no tech, when the customer card lists it, then the row subtitle is "#1851 · Dec 17, 2026"

## Permissions

- [x] Given an owner without `customer.view` on the web dashboard, when a board job shows, then it shows its type and number and no customer name
- [x] Given a tech, when their phone history lists jobs, then only their own jobs and numbers show (the API filters; the screen adds no other source)

## Out of scope

- Phone owner board (Today) and tech job screens: the approved designs show no job number there
  (`today-and-dispatch-today-default`, `job-flow-job-status-on-the-way`). A row when a design does
- Phone jobs list and search rows: already show `{type} · #{number}` (B155, `search.rowTitle`)
- Phone past job read-only screen (`history-and-export-past-job-read-only`): no such screen yet
- Calendar, My schedule, Excel export, ledger lines, web insights (`apps/web/src/features/insights`)
- Any API, contract or database change
