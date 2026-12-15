# Shape: Customers on web (B105, W6)

## Scope

The owner web's `/customers` page (sidebar "Customers", today `ComingSoonPage`): the business's
customers in a table with search and paging, and a customer drawer with their money and every
job, opened from a row. Read only. Sources: product-spec F8 ("Typing a phone shows past jobs,
amounts, notes. Query by `customer_id`"), F10 (one search bar, 250 ms debounce, server paging),
8.6 (who sees customer details), v0-acceptance "F8, F10" (4 phone digits, part of a name or
street finds results, under one second) and "Security and permissions". Built on B25's routes
(spec `../2026-12-15-0157-customer-history/`) and the B101 jobs table as the web pattern
(`../2026-12-15-0030-web-jobs-table/`).

Design (approved 2026-12-13): `design/web/new-customers-owner-and-dispatcher/` Customers list
(Default, Empty, Long content) and Customer detail (Drawer). The Merge duplicates modal is not
built (issue #206).

## What the design needs vs what the API answers

| Design                                 | API today (B25)                                     | Plan                                |
| -------------------------------------- | --------------------------------------------------- | ----------------------------------- |
| Customer name                          | `searchCustomers` item `name`                       | use                                 |
| Phone                                  | item `phone` (E.164)                                | use, `formatUsPhone`                |
| Jobs                                   | item `pastJobCount`                                 | use                                 |
| Total spent                            | item `spentCents` (done jobs, this business)        | use, `formatMoney`                  |
| Address                                | **missing** in the list item (`getCustomer` has it) | add `lastAddress` (contract change) |
| Last job ("Dec 15 · Boiler service")   | **missing** anywhere                                | add `lastJob` (contract change)     |
| "412 customers"                        | answer `total`                                      | use                                 |
| Drawer Total spent, "3 jobs"           | `searchJobs` with `customerId`: `totals`            | use (as the phone card)             |
| Drawer job rows                        | `searchJobs` items: job type, start, tech, amount   | use                                 |
| Drawer phone · address                 | the list row (after the change)                     | use; no `getCustomer` call needed   |
| Owes, Owes/Paid pills, Owes chip       | nothing (no unpaid state in V0)                     | out of scope (#206)                 |
| Possible duplicate, Merge              | nothing                                             | out of scope (#206)                 |
| Residential / Commercial, sites, email | nothing (no such fields)                            | out of scope                        |

The address is searched today (`q` matches the last address) but not shown, so a row found by
"ross" would not say why. "Last job" is F8's "past jobs" at a glance. Both are small, additive,
and come from data the list query already reads.

## Contract change (`packages/shared/src/contract/customers.ts`)

`customerListItemSchema` gets two nullable fields (additive; `searchCustomers` path, access,
body and errors unchanged):

- `lastAddress: string | null`: the customer's saved last address (`customers.last_address`),
  as `customerSchema` already answers it
- `lastJob: { start: UTC datetime, jobType: string } | null`: the customer's newest live job in
  that business by start (`jobs.job_start(scheduled_at, created_at)`, any status, deleted jobs
  left out); null when they have none

The field edit, `pnpm contract` and `openapi.yaml` go in with the red tests (`test-writer`): the
drift test and the B25 repo and phone fixtures fail on the new fields until they are served.

## Database (new migration, functions only, no table change)

- `jobs.customer_last_job(business uuid, ids uuid[]) returns table (customer_id uuid, start
  timestamptz, job_type text)`: jobs module door, not a definer, granted to no one (as
  `jobs.customer_spent`); one row per customer, newest start, reads `jobs_customer_start`
- `customers.search`: `create or replace` with the same signature; each item adds
  `last_address` and `last_job` (`{start, job_type}` or null). Same checks, order and total
- pgTAP: new lines in `supabase/tests/customer_history.sql`. No table change, so no new
  `business_isolation.sql` row (the customers rows already cover the function)

## API (`apps/api/src/modules/customers`)

The repo maps `last_address` and `last_job` to `lastAddress` and `lastJob`. Nothing else.

## The page (`apps/web/src/features/customers`)

1. **Business**: the first business by id where the person has both `customer.view` and
   `job.view_all` (owner and dispatcher; the drawer's history needs every job, and the business
   time zone comes from `getCalendar`, which needs `job.view_all`). None: "No access to
   customers", nothing asked. Display only, the API decides. `viewAllBusiness` grows into
   `firstBusinessWith(businesses, actions)`, and `viewAllBusiness` stays as one use of it
2. **Time zone**: `readBusinessDay` (jobs feature, `getCalendar` for one day) moves down to
   `features/ui`; both pages use it. Until the time zone is known the page shows loading
3. **Header**: `PageHeader` "Customers", subtitle "N customers" from the answer's `total`
4. **Search box** "Search name, phone or street": trimmed, sent as `q` 250 ms after the last key
   (`SEARCH_DEBOUNCE_MS`, moves down from `features/jobs/jobs.ts` to `features/ui`), only at 2
   characters or more. In the POST body, never in the URL
5. **Table** (`Table`): Customer (name, or "No name"), Phone (`formatUsPhone`), Address
   (`lastAddress` or "—"), Last job ("Dec 15 · Boiler service", date in the business time zone,
   or "—"), Jobs (`pastJobCount`, right aligned), Total spent (`spentCents` as dollars, "$0.00"
   stays, right aligned). Long text stays on one line cut with "…", full text in `title` (Long
   content). A click or Enter opens the drawer; the open row is selected
6. **Paging**: `CUSTOMERS_PAGE_SIZE` 25; footer "Showing 1–25 of 412 customers", back and ahead
   arrows (ahead off when `nextCursor` is null, back off on page one). `PagingFooter` moves down
   from `features/jobs/components` to `features/ui` with its words passed in. A search change
   goes back to page one. Order is the route's: newest customer first
7. **Customer drawer** (`Drawer`): title the name (or "No name"); line "phone · last address"
   from the row; card "Total spent" with the done amount and "N jobs" from `searchJobs`
   (`businessId`, `customerId`) `totals`; "Jobs" list, newest first: job type, "date · tech (or
   "No technician") · amount (done only)", `StatusPill` with the job status word. A next page:
   "Show more jobs" adds it. Loading and error (Try again) inside the drawer. Esc or × closes,
   focus goes back to the row
8. **States** (`pageState`): loading, error ("Customers couldn't load", Try again), empty with no
   search ("No customers yet", "New callers are added when you create their first job."),
   empty with a search ("No customer matches “{q}”", "Try the full number or a street name. New
   callers are added when you create their first job."), offline banner over the held list,
   stale banner. The held page shows while the next loads only for the same business

Logic in plain `customers.ts` (business pick, search body, row text, paging, drawer text,
states) tested in node; `CustomersPanel` without hooks tested with `renderToString`; Drawer focus
in a `*.dom.test.tsx`; hooks in `hooks/use-customers.ts`; words in `src/i18n/en.ts`
(`customers.*`); `src/routes/customers.tsx` renders the page.

## Who sees what (8.6)

- Owner and dispatcher (`customer.view`): page and drawer. A tech has no `customer.view`: no
  sidebar link (B99 nav), "No access to customers" if they type the URL, and the API answers
  them an empty list (B25)
- Only the chosen business's customers and jobs: `businessId` is always sent

## Decisions (autopilot, small and reversible)

- Newest customer first, not "sorted by last job" (the route's stable cursor order)
- Job pill shows the job status word (Done, Canceled, ...), not Owes/Paid (as the B25 phone card)
- The drawer reads the row, not `getCustomer` (same fields, one call less)
- Search box above the table, where the design has the filter chips (no chips built); the top
  bar "Search anything" stays the shell's

## Out of scope

- **Owes**: "9 owe money", Owes money chip, Owes card, "Owes $571.50" subline, Owes/Paid pills
  (needs-edan #206)
- **Possible duplicates**: chip, "same phone" subline, drawer banner and Review, Merge duplicates
  modal (needs-edan #206)
- No phone and Commercial chips; Residential / Commercial / "4 sites" sublines; email (no such
  fields; the phone is required, so a missing phone never shows)
- "New customer" button (customers are made by a job's phone, F1; no create route), drawer
  "Edit" (no edit customer route), "New job for Tom" (B84)
- Job numbers "J-1851" (B155), job notes in history (B25 follow-up), opening a job from the
  drawer (no owner job detail route, issue #183)
- Sort by column; customers of several businesses in one table (one business, as the jobs
  table); top bar search and breadcrumb (shell)
