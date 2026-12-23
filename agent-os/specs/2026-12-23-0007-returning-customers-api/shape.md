# Shape: customers who come back (B464)

Slice of `2026-12-22-2030-insights-v4` (approved by Edan, 2026-12-22): the API behind "Customers who come
back" and "Call again", web and phone (B465). Pictures: `design/v4/insights/web-returning-customers`,
`phone-returning-customers`, `phone-call-again`. Follows `2026-12-23-0004-owner-insights-api` (B458).

## Routes (contract first: `packages/shared/src/contract/analytics.ts`)

| Method | Path                               | Access                                   | Id                      |
| ------ | ---------------------------------- | ---------------------------------------- | ----------------------- |
| GET    | `/v1/insights/returning-customers` | `analytics.view_all`                     | `getReturningCustomers` |
| GET    | `/v1/insights/call-again`          | `customer.view` and `analytics.view_all` | `listCallAgain`         |

- **Input** (query): `businessId`; the first also takes `month` (`yyyy-mm`, optional: the current month)
- **Access**: `assertCan` in the route for each action, then membership and the actions live in the database.
  Without `customer.view` the first route still answers, with `bestCustomers` null
- **Answer 200**: `returningCustomersSchema`, `callAgainSchema`
- **Errors**: 400 `validation_failed` (bad input, or a future month, path `month`), 403 `permission_denied`,
  404 `not_found` (not in the business)
- **Additive**: no other answer changes. Not in `analyticsRoutes` yet: `test-writer` adds them and runs
  `pnpm contract`

## Rules

- **Finished job**: done and not deleted, at its `closed_at` in the business time zone. A canceled job never
  counts, neither as a first job nor as coming back
- **Came back**: the same `customers` id has an earlier finished job in this business (by `closed_at`, then id).
  Two jobs on one day: the second came back. The first one is new
- **Against the month before**, **kept**, **expected** and the **kept line**: the same rules and code as B458,
  for past customers' jobs only. A booked job is a past customer's when they have a finished job by now.
  "3 more booked" is `jobsAdded + jobsWithoutPrice`
- **Share**: jobs from past customers of all done jobs. More, same or fewer compares whole percents (23 and 23
  is the same), with the same days of the month before. Under 3 done jobs: `not_enough_jobs`
- **Come back rate**: customers whose first finished job was in the 3 months that end 3 months before the asked
  one (December: July to September, as in the picture), and who had another finished job within 2 months.
  Those months are always at least 2 months old, so the rate does not move during the month. "Within 2
  months" counts days: July 5 up to and with September 5; a shorter month stops at its last day
- **By job type and tech**: of the first job. Rates: the best among rows with 3 or more first jobs is named,
  a tie goes to the first row. Nobody came back: null title, also with one tech. Only rows with under 3 first
  jobs came back: `not_enough_jobs`. "No tech" is last and never named
- **Best customers**: 2 or more finished jobs, ever, up to the end of the asked month; the 5 with the most
  jobs, then most charged. Named only with 3 or more
- **Call again**: as of today, whatever month the page shows. 2 or more finished jobs, the last one 3 months
  ago or more (December 22: up to and with September 22), and no open job at any date. Most charged first,
  which is the order in the picture
- **Erased customers** are in no list and not in `callAgain`. Their jobs stay in the counts and sums, which
  name no one, so the numbers still match Insights

## Inside

- Migration `20261223203000_returning_customers.sql`, functions only, no table change. Doors, granted to no one:
  - `jobs.done_by_customer(business, before)`: finished jobs with customer, tech, job type, `closed_at`, amount
  - `jobs.booked_in`: the same filter, now also with `customer_id` (dropped and made again; revoke it again)
  - `jobs.customers_with_open_job(business)`: customer ids
  - `customers.contacts_of(business, ids)`: id, name and phone, without erased ones
- `analytics.returning_customers_on(business, month, sees_customers, today)` and
  `analytics.call_again_on(business, today)` hold the sums, tested with a fixed `today`. One function
  (`analytics.customers_to_call`) finds who to call again, for the list and the count.
  `analytics.returning_customers(business, month)` and
  `analytics.call_again(business)` check the caller and pass today: the only ones granted, to `jovi_api` only
- Kept money comes from `jobs.closed_rows_in` for the 2 months that show it. "Had a job before" needs every
  finished job of the business: one read of an existing index, no new index (0.3 s for a business with 50,000
  jobs, 0.02 s with 5,000). `db-reviewer` checks the plan
- `domain/`: `came-back.ts` for the titles and rates. The kept line, expected and same day of B458 are reused
  (`overTime` moves out of `get-owner-insights.ts` to `over-time.ts`). New: `application/get-returning-customers.ts`,
  `application/list-call-again.ts`, `returning-customers.routes.ts`, `returning-customers.repo.ts`

## Months near year 0

These pages read up to 5 months before the asked one. Asked for the first months of year 1, B458 reached year 0,
which `monthSchema` refuses, and answered 500. `monthSchema` now refuses years 0000 and 0001, so every month
route answers 400 there. Months an answer reaches back to use a looser schema that still allows year 0001, so
`0002-01` answers 200. No business has data from those years.

## Small decisions (easy to change)

- Two routes, because only the list holds phones and it needs one action more. The page counts them
  (`callAgain`) for someone without `customer.view`: a count names no one
- The call again list has no cursor: it holds at most 100, and `total` says how many there are. A pilot has a
  handful, and a customer leaves the list when booked. A cursor can be added later without a break
- A person erased and saved again is a new customer

## Out of scope

- Both screens and the words of the titles (B465)
- The Export button in the web picture: no export of customers exists. B465 decides what it opens
- One tech's own returning customers: the parent spec has no such page
- Marking a customer as called, or sending them a message
