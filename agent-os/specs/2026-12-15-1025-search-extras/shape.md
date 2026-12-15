# Shape: Search extras on the phone Jobs tab (B153)

## Scope

F10 on the phone: the Jobs tab (now "coming soon") becomes the filtered job list of the approved
design, with the B24 search (`searchJobs`), tech names in the Technician filter group, and saved
filter sets. Item row: "Search extras: saved filters, area filter, 'owed to you' filter, tech
names for the filter chips (F10; from B24)". Only what the approved designs show is built.

Designs (approved 2026-12-13):

- `design/mobile/search-and-filters-shared/`: Jobs / Filtered (title, bookmark button, search
  box "Search name, phone, address, job #", chips "Filters · 3" + active picks "November", "Dani",
  "Cash", line "23 jobs" and "$2,980 total · $1,937 owed to you", rows with icon, "Job type ·
  #1042", "Customer · Dec 10", amount, chevron) and Filter jobs / Sheet (Date, Status,
  Technician, Payment, Amount, toggle `Save as "Dani · cash"`, Reset, "Show 23 jobs")
- `design/mobile/states-search-and-filters/`: Jobs Empty ("No jobs match", Clear filters),
  Loading ("Loading filtered jobs…"), Error ("Filtered jobs couldn't load", Try again), Offline
  ("You're offline", Check connection), Long content

Where B24 lives: API `apps/api/src/modules/jobs` (`searchJobs`, SQL `jobs.search_jobs`), contract
`packages/shared/src/contract/jobs.ts` (`jobFiltersSchema`, `searchJobs`). Phone: only
`features/history` (B27 month detail, own `FilterSheet` with Status and Payment) calls it today.
The web jobs table (B101) reads tech names from `getCalendar`.

## Routes (contract written in `contract/jobs.ts`, not yet in `jobRoutes`)

| Method | Path                | Access                       | Errors                                                                 |
| ------ | ------------------- | ---------------------------- | ---------------------------------------------------------------------- |
| GET    | `/v1/saved-filters` | `signed_in` + `assertMember` | 400 `validation_failed`, 404 `not_found`                               |
| POST   | `/v1/saved-filters` | `signed_in` + `assertMember` | 400 `validation_failed`, 404 `not_found`, 422 `too_many_saved_filters` |

- `listSavedFilters`: query `{ businessId }`, answer `{ savedFilters: SavedFilter[] }` (the
  caller's own, live, last changed first, at most `MAX_SAVED_FILTERS` = 20, unpaged)
- `saveFilters`: body `{ businessId, name (trimmed, 1-60), filters }`, answer 200
  `{ savedFilter }`. The same name for the same person and business (case-insensitive) replaces
  the filters and `updatedAt` (an upsert, so a retry answers the same: not `idempotent`). A new
  name past 20 is 422 `too_many_saved_filters`
- `SavedFilter` = `{ id, businessId, name, filters, updatedAt }`; `filters` =
  `savedJobFiltersSchema` `{ date?: this_week | this_month | last_month, statuses?, techIds?,
  paymentMethods? }`, at least one on save (400). Dates stay relative so a saved "this week"
  means this week when used. No search text and no amounts (the sheet does not save them)
- Access: the caller's own records in one business (http-contract "own records" rule, like
  notification settings): `signed_in`, `assertMember` (404 when not a member), and the database
  keeps each person to their own rows. Every member may save (design: "Everyone")
- `techIds` are stored as given and never trusted: `searchJobs` re-filters them (a tech only ever
  sees own jobs)

## Database (jobs module)

New migration, new table `jobs.saved_filters`: `id`, `business_id`, `user_id`, `name`,
`filters jsonb`, `created_at`, `updated_at`, `deleted_at`. Unique `(business_id, user_id,
lower(name)) where deleted_at is null`. RLS: a person reads and writes only their own rows in
businesses of `platform.my_business_ids()`. Business isolation lines go next to the jobs lines
in `business_isolation.sql`. The 20 cap is checked in the same transaction as the insert.

## Phone (`apps/mobile/src/features/search`, door `index.ts`)

- **Jobs tab**: `app/(tabs)/jobs.tsx` renders the feature's `JobsList` as `TabScreen` children
  (keeps the Customers link action). Business: the one single-business screens already use
  (first business, as `historyBusiness`); the list sends that `businessId`
- **Search box**: `q` after 250 ms (product spec F10), at least 2 characters (as customers)
- **Chips row**: "Filters · N" (N = groups picked; opens the sheet), then one chip per pick
  (date label, tech name, payment, status). A pick chip opens the sheet too
- **Line**: "N jobs" and "$X total" from `totals` of that business
- **Rows**: job type icon, "Job type · #number", "Customer · Mon d" (customer null: tech name),
  amount for done jobs, chevron. Paging on scroll (`nextCursor`). Rows open nothing yet (the past
  job screen is its own row, as B27). The job type icon and the chevron wait for `@jovi/ui`
  icons (it has only chevron-back), so rows draw text only for now
- **Filter sheet** (own component in `features/search`): Date (This week, this month's name,
  Last month; bounds by the business time zone with `monthBounds`), Status (Open / Done /
  Canceled, as B24/B27), **Technician** (owner only: names from `getCalendar` `techs` for today,
  `job.view_all`; a tech sees only own jobs, so the group is hidden), Payment (Cash, Card, Check,
  Zelle, Venmo). One pick per group, as B27. Reset clears all. "Show N jobs" counts with
  `searchJobs` `limit: 1`
- **Save toggle**: `Save as "<name>"`, name = the picked chip labels joined by " · " (tech, then
  payment, then date, then status; e.g. "Dani · cash"). Shown when at least one group is picked.
  On + Show saves with `saveFilters`, then applies. When the picks equal a saved set (from
  `listSavedFilters`), the toggle shows on and Show does not save again. On 422 the sheet says
  "You keep 20 saved filters already" and the filters still apply
- **States**: Empty, Loading, Error (Try again refetches), Offline (Check connection refetches),
  text through `t()`; the card is `StateCard` from `@jovi/ui` (moved down from `my-schedule`,
  which uses it too)
- Screen thin: query bodies, chip labels, save name, date bounds in plain `.ts` (vitest)

## Decisions (autopilot, small and reversible)

- The Jobs tab shows one business, like history and board; the cross-business list (ADR 0010)
  comes with a business picker on the phone
- Technician names reuse `getCalendar` (as web B101): no new route
- No delete or rename of saved sets here (no design); the 20 cap keeps the list bounded

## Out of scope

- **Picking a saved set** (what the bookmark button opens): no design shows it. Design question
  for Edan; the bookmark button waits for that design. Saved sets are stored and listed by the
  API now
- **"$X owed to you"** on the list line: product question (needs-edan): what it sums on a
  filtered job list (owner: cash techs hold for these jobs? tech: their unpaid share?). It is
  ledger data, not job data
- **Area filter**: no group in the approved sheet, and no areas yet (B62)
- **Job type filter** (F10 lists a job type chip): no Job type group in the approved sheet. Comes
  with a design that shows it
- **"Cash not handed in"** saved filter (F10 example): needs a hand-in state per job, which is
  ledger data, not a job filter; the sheet saves only its own groups (same question as "owed to you")
- **Amount slider** (no range slider in `@jovi/ui`) and **Custom date** (no date picker design)
- Search everything screen (results grouped by type) and the "Search or create a job…" bar
- Delete or rename a saved set; the same filters in insights
- Technician chips in the B27 month detail sheet (its own row)
