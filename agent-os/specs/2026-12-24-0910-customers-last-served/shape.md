# Shape: customers by who was served last, notes in their history (B580, B600)

Finishes `../2026-12-24-0400-phone-customers-v4/` (B507): its "Follow-up" and the parent's "who was served lately
first". Pictures: `design/v4/calendar-customers/phone-customers.png`, `phone-customer.png`.

## 1. `searchCustomers` can order by last job

`POST /v1/customers/search`, access and errors as today. New optional input `order: "last_job"`; the answer does not change.

| `order`    | Order                                                                                      |
| ---------- | ------------------------------------------------------------------------------------------ |
| left out   | the last saved customer first, as today (the web and phones not updated yet)               |
| `last_job` | `lastJob.start`, latest first; no live job: when the customer was saved. Ties: by id, down |

- The cursor holds that same time as the database wrote it, so microseconds survive
- SQL: `customers.search` gets a last argument `by_last_job boolean default null` (drop and create, grants again),
  from its newest definition `20261225230000` (B620: company and properties in the search and the answer).
  Each item also answers `at`, the time it stands at. `created_at` stays in the answer for the API before this one
- With `by_last_job`, one new door `jobs.customer_last_start(business, ids)`, called once per business over the
  matched customers, never per row; only the start
  shown (`jobs.shown_start`, B627: a job done early stands at its close, as in `lastJob`), no job type. `jobs.customer_last_job` still reads only the page.
  Without it, that door is not called: today's plan does not change
- Speed: one index read (`jobs_customer_start` or `jobs_business_customer`) per matched customer. Tried on 10,000 customers with 2 jobs each: 45 ms. No new index

## 2. `searchJobs` answers the quote and, for one customer, the notes

`POST /v1/jobs/search`, input, access and errors as today. Each item becomes `jobSearchRowSchema`:

| Field              | Not null when                                                                                                     |
| ------------------ | ----------------------------------------------------------------------------------------------------------------- |
| `quotedPriceCents` | the job is open, a quote is set, and the caller has `job.view_all` in its business, live                          |
| `notes`            | `customerId` was asked, the job has notes, and the caller has `job.view_all` and `customer.view` there, both live |

- **Techs get nothing new**: without `job.view_all` both are null, also on their own job
- SQL: `create or replace` of `jobs.search_jobs` (same arguments) from `20261224090100`, still the newest, adding the two fields to
  `jobs.list_row(...)`, as `jobs.jobs_table` does. The rights are read once per call (`platform.my_business_ids_with`).
  `plannedStart` (B627) comes with `jobs.list_row` as before
- `jobs.list_row`, `jobListItemSchema`, `searchJobsTable`, the web and the Excel file do not change

The schema is in the contract already. Build puts it in `searchJobs` (`pageOf(jobSearchRowSchema)`) together with the
API that answers it: alone it would not typecheck.

## 3. The phone

- **List**: asks with `order: "last_job"`, also in a search. The card's title is "Lately", not "Newest first", also
  with no customer yet (`design/v4/empty-states/phone-customers.png`)
- **Job row of a customer**: the end reads "Quote $130" for an open job with a quote (the words of `search.quote`), "$185"
  for a done one, nothing for a canceled one. Notes stand under the line, as they were saved
- **Jobs as list rows** (B600): each loaded job is its own item of the page's `FlatList`, in one card with "Jobs" and
  "Newest first" on the first part. Loading, failed and empty stay one card
- **One `Refused`** (B600): `customers-read.ts` uses `Refused`, `isRefused` and `orRefused` of `@jovi/shared`; its own three go.
  A refused page still takes the pages before it out of memory
- Bundle: at most 2 KB more, measured against `pre-develop`

## Decisions (autopilot default, easy to change)

- **Last served = the job the row shows** (`lastJob`: newest live job by start, any status), so the days on the page
  always go down. A job booked for next week puts its customer first; a canceled one counts too, as `lastJob` does today
- `order` is an input, not a new order for everyone: older phones keep theirs, and a cursor may cross a deploy. The web
  asks for `last_job` too: after an import its first rows were customers of years ago
- The quote needs `job.view_all`, as the Jobs table and the last amount of `lookupCustomer` do. B507 also wished
  it on a tech's Jobs tab: not done, a tech gets nothing new
- Notes only with `customerId`: they can hold a gate code, so no other list carries them
- The picture has no notes. F8 asks for them, so they use the row's own gray line, no new part. Not cut: rows open nothing
- The web's customer drawer gets the notes from the API but does not show them yet

## After pre-develop moved (2026-12-25)

#901 and #899 are merged. #920 (B620) gave customers a company and properties, B627 a shown start, B596 who typed the
email: all stay as they are, this work only adds the order, the quote and the notes on top.

## Order with open PRs (as of 2026-12-24)

- #901 moves `CustomerPart` to `CardPart` in `@jovi/ui` and edits both customers screens: do the phone part after it is
  in `pre-develop`, on `CardPart` (add the `count` that `GroupCard` has). Until then build only the API part
- #899 edits other lines of `contract/jobs.ts` and the jobs `ports.ts`. Here only `JobSearchRows` in `ports.ts` changes
  its row type (one line and its import)

## Touches

`apps/api/src/modules/customers`, `apps/api/src/modules/jobs` (job search only), `apps/mobile/src/features/customers`,
`apps/mobile/src/i18n/en.ts` (own keys), `packages/shared/src/contract/{customers,jobs}.ts`, `packages/ui/src/components/CardPart*`
(after #901), `supabase/migrations`, `supabase/tests`, `supabase/AGENTS.md`. Functions only: no table, column or index.
