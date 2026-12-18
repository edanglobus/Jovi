# Acceptance: History empty state on web (B215)

Each line becomes one test with the same words. Tests are written before code.
Sources: product spec F12 (Monthly archive); `reference/v0-acceptance.md` "F9, F12" (the page
shows the API's numbers) and "Security and permissions"; B71 acceptance ("Given no month with a
job, when the screen loads, then it shows the History Empty state"); design
`design/web/07-reports-and-payroll-owner-and-dispatcher` Empty (`130:11381`). Logic in
`archive.ts` tested in node; the page with `renderToString`.

## Rule (`archive.ts`)

- [ ] Given the answer has no months, when the page decides, then it is empty
- [ ] Given every month answered has 0 jobs, when the page decides, then it is empty
- [ ] Given one month answered has 1 job, when the page decides, then it is not empty

## Page (design 07 Empty)

- [ ] Given an empty answer, when the page shows, then "No collected revenue in this period" and "Revenue and pay are calculated from collected jobs." show with the chart icon
- [ ] Given an empty answer, when the page shows, then no year chip (not even "All time") and no table show
- [ ] Given an empty answer, when the page shows, then the header reads "History" and its subtitle, and Export to Excel shows by the same actions as before (B211)
- [ ] Given an empty answer, when the page shows, then no "Change date range" button shows
- [ ] Given an empty answer held, when the browser is offline, then the offline banner shows above the empty state
- [ ] Given an empty answer held, when a reload fails with another code while online, then the "Couldn't refresh" banner shows above the empty state
- [ ] Given months where only an older month has jobs, when the page shows, then the chips and table show, and the months with no jobs read "$0" and "0"

## Permissions (display only; the API decides, 8.6)

- [ ] Given a person with no business giving `analytics.view_all`, when the page shows, then "No access to insights" shows, not the empty state
- [ ] Given business A has months with jobs, when the business in view changes to B with an empty answer, then A's rows are gone and B's empty state shows

## Out of scope

- An action button on the History empty state (product choice, see `shape.md`)
- API, contract or DB changes; the phone's History; This month and Compare periods
