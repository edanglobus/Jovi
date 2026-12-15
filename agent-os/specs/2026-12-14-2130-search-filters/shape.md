# Shape: Search and filters on the job list (B24)

## Scope

F10 in the API: one job list with a search box and filter chips, which the screens of B25
(customer history), B27 (history and export of the filtered list) and B101 (web Jobs table)
call. No screen here. Filter set from the approved designs:
`design/mobile/search-and-filters-shared/` (Date, Status, Technician, Payment, Amount; "23 jobs
· $2,980 total") and `design/web/03-jobs-and-customers-owner-and-dispatcher/` (search, date,
Status, Technician, paging "Showing 1-8 of 12 jobs").

No job list route exists yet (only create, status, close, work, board, calendar), so this adds
the list rather than a second one.

## Route

| Method | Path              | Access                          | Errors                                                                                                    |
| ------ | ----------------- | ------------------------------- | --------------------------------------------------------------------------------------------------------- |
| POST   | `/v1/jobs/search` | `signed_in` + `noBusinessCheck` | 400 `validation_failed`, 403 `permission_denied` (turned off after the token was issued), 404 `not_found` |

Contract: `searchJobs` in `packages/shared/src/contract/jobs.ts` (with `jobListItemSchema`,
`MAX_SEARCH_IDS`, `PHONE_SEARCH_MIN_DIGITS`, `TECH_CONTACT_HOURS`). It joins `jobRoutes` (and
`openapi.yaml`) with the red tests: `app.test.ts` refuses a contract route the app does not serve.

- **POST, not GET**: the search text is often a phone or a name, which must stay out of URLs and
  access logs (same rule as `lookupCustomer`). Read only, so not `idempotent`
- **Body** (every field optional, all given filters must match): `businessId`, `q` (2-100
  chars), `statuses[]`, `techIds[]`, `jobTypeIds[]`, `customerId`, `paymentMethods[]`,
  `minAmountCents`, `maxAmountCents`, `from`, `to` (UTC, start in `[from, to)`), `limit` (1-100,
  default 25), `cursor`. 400 when min > max, from >= to, or the cursor is not ours
- **Answer 200**: `{ items: JobListItem[], nextCursor, totals: [{ businessId, jobs, amountCents }] }`.
  `JobListItem` = `{ id, businessId, status, urgent, jobType { name, icon }, customerId,
  customerName, address, techId, techName, start, closedAt, amountCents, paymentMethod }`.
  Totals count every page (for "23 jobs", "Show 23 jobs", "1-8 of 12") and sum done amounts,
  one per business: money is never added across businesses (ADR 0010)
- **Order**: newest start first, `start` = `jobs.job_start(scheduled_at, created_at)` (as the
  calendar), then id. Cursor = `(start, id)` with `platform/cursor`

## Who sees what (8.6, ADR 0010)

- Businesses read = the caller's live active memberships (`platform.my_business_ids()`), or only
  `businessId` when given (`assertMember` in the API: 404 when not a member, and the database
  checks again). A disabled membership drops that business at once
- Per business: `job.view_all` (checked live) sees every live job; `job.update_status` (checked
  live, `platform.my_business_ids_with`) sees only jobs they hold (`tech_id` = caller); anyone
  else sees none. Offers they have not taken are not theirs. `job.update_status` is the action
  the role model gives whoever works jobs (technician role: `job.accept`, `job.update_status`,
  `job.close`) and the one `jobs.work_view` checks for a tech reading their own job, so a role
  that loses it stops seeing held jobs at once (security review)
- `customerName` and `address` are filled when the caller has `customer.view` in that business,
  or the job is their own and not closed, or closed less than `TECH_CONTACT_HOURS` (24) ago.
  Else null. The 24 h is a constant now; "owner can change" (8.6) is a later setting
- `q` matches only through fields the caller may see on that job, so a tech's text search never
  finds their own old job by a phone or name they can no longer see
- No phone in the answer (no list design shows it)

## Search (`q`)

- A job matches when any of these contain `q` (case-insensitive, `%` and `_` taken as text):
  job address, job notes, customer name; or when `q` holds at least `PHONE_SEARCH_MIN_DIGITS` (4)
  digits and the customer's E.164 phone contains those digits ("555-12 34" -> `5551234`)
- Customer name and phone come from the customers module through a new door function,
  `customers.search_ids(business, term, digits) returns setof uuid` (definer-called only, granted
  to no one), in this item's migration. **No `customers.*` table changes** (another item may
  work there): no new column or index on `customers.customers`. It reads one business's
  customers through the existing `customers_business_phone (business_id, phone)` index prefix
  and filters them: at pilot size (a business with 10k jobs has fewer than 10k customers) that
  is a few ms. A trigram index on customer name and phone is a follow-up for the customers
  module if a business grows past ~100k customers
- Job number (`#1042`, `J-1849` in the designs): jobs have no number yet, so not searchable here

## Database (`jobs.jobs` indexes only)

Indexes in their own migration (`20261214213100_job_search_indexes.sql`), plain
`create index if not exists`, not `concurrently`: `supabase db push` runs each file as one
implicit transaction (`standards/database/migrations.md`). Fine at pilot size.

- `jobs_business_tech_start` (`business_id, tech_id, jobs.job_start(scheduled_at, created_at) desc`)
  where `deleted_at is null`: a tech's own list
- `jobs_customer_start` (`customer_id, jobs.job_start(...) desc`) where `deleted_at is null`:
  customer history (B25)
- The owner's unfiltered list uses the existing `jobs_business_start`
- **No trigram indexes**: the search starts from the business's jobs (and the caller's rights)
  and filters text on them, fast at pilot size (10k jobs under 1 s). Past ~100k jobs in a
  business, start the text search from trigram matches on address and notes, and add `pg_trgm`
  with `jobs_address_trgm` / `jobs_notes_trgm` GIN indexes in that change, with the query that
  uses them (AI review: no unused indexes)
- `jobs.search_jobs` runs with `set jit = off`: the per-row `jobs.job_start` calls price the plan
  over `jit_above_cost`, and JIT compiling took about 4 s on a cold CI runner (CI `db` job)

Search migration (`20261214213000_job_search.sql`):

- `platform.like_contains(term)`: the one ILIKE "contains" pattern with `\`, `%`, `_` escaped,
  used by both search functions
- `TECH_CONTACT_HOURS` and `PHONE_SEARCH_MIN_DIGITS` are repeated in the SQL with a keep-in-sync
  comment; `job-search.repo.test.ts` fails when they drift
- `jobs.search_jobs(...) returns jsonb`: security definer, granted to `jovi_api` only, runs as
  the caller (`asCaller`), reads businesses and actions live, answers `{ items, totals }` for
  `limit + 1` rows after the cursor. Names through `identity.member_name`, job type name and
  icon from `jobs.job_types`
- Speed: under 1 s for 10,000 jobs in one business (v0-acceptance), checked by a DB-backed test
  with 10k seeded jobs (`pnpm test:db`)

## Decisions (autopilot, small and reversible)

- One route for list and search (a list with no filters is the plain job list)
- The date filter is on the job's start (scheduled or made), in UTC; the app turns "This week",
  "November", "Last month" into `from`/`to` with the business time zone (board and calendar
  answer `timeZone`)
- Status chips "Open / Done / Canceled" are app groups: Open = `new, offered, accepted,
  on_the_way, arrived`
- Amount and payment filters match done jobs only (others have no amount)

## Out of scope (follow-up rows for the run)

- **Saved filters** ("Save as Dani · cash", "Save view"): data per business, needs a table and
  routes. Proposed row: "Saved filters per business and person (F10)" (needs B24)
- **Area filter**: no areas yet (B62)
- **Job number** search and display: no job number exists; the designs show two formats
  (`#1042`, `J-1849`), a product choice for Edan (`needs-edan`)
- **"Owed to you"** on the mobile list header: ledger, not job data; B27 or a later row
- **Tech chip names** for the filter sheet: the calendar answers techs; a members list is B101's
- Sort other than newest first, Excel export (B27), screens (B25, B27, B101)
- The analytics screen using the same filters (product-spec F10 "Same filters work in analytics")
