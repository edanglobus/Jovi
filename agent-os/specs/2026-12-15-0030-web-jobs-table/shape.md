# Shape: Web jobs table (B101, W3)

## Scope

The owner web's `/jobs` page (sidebar "Jobs", today `ComingSoonPage`): every job of the business
in a table, with search, quick views and filter chips, paging, and a job drawer that opens from a
row. Read only, on the B24 search route. Product spec F10 (one search bar, filter chips, server
paging, 250 ms debounce) and v0-acceptance "F8, F10" (4 phone digits, part of a name or street;
combined filters match all). No API, contract or DB change.

**Split**: the New job drawer is not in this item (too big for one PR: job types, customer
lookup, custom fields, open job warning, draft). Proposed new row, see Out of scope.

## Design (which frame wins)

- **Page**: `design/web/03-jobs-and-customers-owner-and-dispatcher` Jobs list (newest, approved
  2026-12-13): title "Jobs" and "Track open work, completed jobs, and invoices." (subtitle kept
  without "and invoices": there are no invoices in V0, so "Track open and completed jobs."),
  quick view chips, search box, filter chips, table, paging footer "Showing 1–8 of 12 jobs", and
  the Loading (skeleton rows), Error, Empty and Offline frames
- **Job details**: the two designs disagree. 03 "Job detail" is a full page (status history,
  people with phones, photos, invoice, notes, Edit job); the older `jobs-and-customers` frame
  opens a **drawer** beside the table ("Details open in a drawer so the list stays in view.
  Esc closes."). The rule says the newer folder wins, but the 03 page needs data no route
  answers to the owner (timeline, phones, notes, photos, invoice; `getJobWork` is the tech's
  own active job only) and a deep link by job id (search has no job id filter). Choice: build
  the **drawer** (older approved frame, and the backlog row says "job drawer"), filled only from
  the search row; the 03 page waits for a job detail route (needs-edan, proposed rows below)
- **Filter chips**: 03 shows "Status", "Technician", "More filters" chips but no frame of what
  they open. The approved shared filter sheet (`design/mobile/search-and-filters-shared`,
  "Filter jobs": Date, Status, Technician, Payment, Reset, "Show 23 jobs") is the only filter
  frame, so each chip opens it, as a `Drawer` on web. The active date shows as a removable chip
  ("This week ×", both web designs)
- **Status words**: 03 uses Unassigned, Scheduled, Working, En route, Paid; the dashboard (B100)
  shows glossary statuses. Same words on every page: the dashboard's `StatusPill` (New,
  Offered, Accepted, On the way, Arrived, Done, Canceled) moves to `features/ui` and is reused
- **Header count**: "12 jobs" (03) plus the done total "$2,980 total" (older frame) from the
  answer's `totals`. 03's "6 unassigned" needs a second count; left out

## Routes used (existing only)

| Method | Path              | Access         | Used for                                                       |
| ------ | ----------------- | -------------- | -------------------------------------------------------------- |
| POST   | `/v1/jobs/search` | `signed_in`    | the table: `items`, `nextCursor`, `totals` (B24)               |
| GET    | `/v1/calendar`    | `job.view_all` | `timeZone` and `techs` (names for the Technician filter), once |

The calendar is asked once per page visit with `days` 1 and the browser's date, only for the
business time zone and the tech names (no members list route yet, B114; the phone reads the
time zone from `getBoard` the same way). Long stale time, not polled. The search waits for it:
until the business time zone is known the page shows loading (never the browser's midnights);
if the calendar fails the error state shows and Try again asks the calendar again.

## The page

1. **Header**: `PageHeader` "Jobs" and subtitle. No New job button (split, see Out of scope)
2. **Quick views** (03): All jobs (no status filter), Needs dispatch (`new`, `offered`),
   In progress (`accepted`, `on_the_way`, `arrived`), Paid (`done`). One is active; picking one
   sets the status filter, and changing Status in the filter drawer clears the quick view
3. **Search box** "Search jobs, customers, or addresses": text trimmed, sent as `q` 250 ms after
   the last key, only when 2 characters or more (the contract minimum). Never in the URL
4. **Filter chips**: active date chip with ×, then Status, Technician, More filters; each opens
   the Filter jobs drawer. Groups: Date (This week, This month, Last month, as the shared filter sheet; no Today), Status
   (Open, Done, Canceled; Open = `new, offered, accepted, on_the_way, arrived`, as B24), Technician
   (one chip per tech from the calendar), Payment (Cash, Card, Check, Zelle, Venmo). Reset clears
   them; the button "Show N jobs" closes the drawer. Choices apply at once (the count is the
   live answer's total). Date presets become `from`/`to` in UTC from the business time zone
   (week Monday to Sunday, as the calendar)
5. **Table** (`Table`): Service / address (job type name, address under it), Customer,
   Technician ("No technician assigned" when none), Status (`StatusPill`, urgent mark), Total
   (done amount as dollars, else "—"), Start (date and time in the business time zone). Hidden
   customer or address (null) shows "—". Long names cut with "…" (Long content frame). A click
   or Enter opens the job drawer; the open row is selected
6. **Paging**: `JOBS_PAGE_SIZE` 25 per page. Footer "Showing 1–25 of 40 jobs" from `totals.jobs`;
   back and ahead arrows (ahead off when `nextCursor` is null, back off on page one). Any filter
   or search change goes back to page one
7. **Job drawer** (`Drawer`, older frame): title "{job type}", status pill; When (start, business
   time zone); Customer (name, address); Technician (name or "No technician assigned"); for done
   jobs the amount, payment method and closed time. Esc or × closes, focus goes back to the row
   (B120 DOM test). No actions (see Out of scope)
8. **States** (`pageState`): loading (03 Loading: "Loading jobs list…" and skeleton rows), error
   ("Jobs couldn't load", "Your filters are still selected. Try loading this list again.", Try
   again), empty ("No jobs match these filters", "Try another search or clear your filters to
   see more jobs."; Clear filters button only while a search or filter is on), offline
   (`OfflineBanner` above the held list), stale ("Couldn't refresh" banner, as the dashboard).
   No business with `job.view_all`: "No access to jobs", nothing asked

## Decisions (autopilot, small and reversible)

- **Business**: `viewAllBusiness` (first business by id with `job.view_all`), sent as `businessId`.
  The held page shows while the next loads only for the same business (never another's rows)
- **Filters live in page state**, not the URL (as the calendar). The search text must never be
  in a URL (B24 made search a POST for that). Filters in the URL can come with saved views
  (see Out of scope)
- **Logic in plain `.ts`** (`jobs.ts`: quick views, filter to search body, date presets, paging
  cursors, row text, states) tested in node; the page without hooks (`JobsPanel`) tested with
  `renderToString`; hooks in `hooks/use-jobs.ts`
- **`StatusPill` moves** from `features/dashboard/components` to `features/ui` (door
  `index.ts`), keys `dashboard.status.*` become `status.*`. This edits two dashboard imports
  (outside the item's planned folders; no other open PR touches them)
- **No polling**: TanStack Query asks again on window focus and on Try again. Live updates
  (B122 pattern) later

## Out of scope

- **New job drawer** (`design/web/new-job`, `design/web/04-new-job-owner-and-dispatcher`):
  split from B101. Proposed row: "W3b New job on web: phone first, customer fill, job type with
  custom fields, open job warning, Send job (B10 create, lookup, job types)". Designs disagree:
  04 (newer) is a full page with a Dispatch panel and Booking summary, `new-job` is a drawer
  (needs-edan which wins, issue #183). Its who gets it, date and time, address autocomplete wait for B79,
  B81, B82; the New job button arrives with it
- **03 Job detail page** (status history, people with phones, photos, invoice, notes, Open map,
  Call): needs an owner job detail route (none in the contract). Proposed rows: "Owner job
  detail route: job, contact, timeline from job events" and "W3c Job detail page on web
  (design 03)". needs-edan: drawer or page (issue #183)
- Drawer actions: Cancel job (B108), Choose a tech, reassign (B109, B147), Resend offer,
  Edit job (B85); customer "Open" and past jobs (B25, B105); customer email (B124)
- **Job ID column** and job number search (`J-1849` / `#1043`): jobs have no number
  (needs-edan from B24)
- Row checkboxes, bulk "Assign J-1849", Clear selection (B109)
- Export CSV (B27), Save view and saved filters (needs a table; proposed by B24)
- Custom date range (date picker, no web frame), Amount range filter (slider, no web frame),
  job type filter (not in any filter frame), area (B62)
- Sort by column (03 "Window ↓"; the route orders newest start first only), "6 unassigned" count,
  arrival window end (the row has start only), quoted price for open jobs (not in the row)
- **Filters in the URL**: product spec F10 says filters live in the URL. Deferred with saved
  views (they need the same filter encoding, and the search text must stay out of URLs); Edan's
  questions on saved views, the job detail drawer vs page and New job are in issue #183
- **"Owed to you" header** (older `jobs-and-customers` frame): balances owed between owner and
  techs belong to Money (B102), not the jobs list; 03 (newer) has no such header
- **Today date choice**: not in the approved shared filter sheet (This week, month, Last month,
  Custom), so not offered; Custom waits for a date picker frame
- J / K / Enter / "/" shortcuts row, top bar "Search anything Ctrl K", breadcrumb (shell)
