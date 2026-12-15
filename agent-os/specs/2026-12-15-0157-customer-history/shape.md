# Shape: Customer history screen (B25)

## Scope

F8 on the phone: the owner (anyone with `customer.view`) finds a customer by name, address or
phone digits and opens their card with past jobs and money. Sources: product-spec F8 ("Typing a
phone shows past jobs, amounts ... Query by `customer_id`"), 8.6 (who sees customer details),
v0-acceptance "F8, F10". Designs (approved 2026-12-13):
`design/mobile/new-owner-phone-dashboard-and-customers/` "Customers list" (Default, Empty) and
"Customer detail" (Default).

Reuses: B09 customers module (`customers.customers`, `customerSchema`, `customers.answer`), B24
`searchJobs` with `customerId` for the job rows and the "Total spent · N jobs" numbers (its
`totals`), B24's 24 h rule for techs (`TECH_CONTACT_HOURS`), `platform.like_contains`,
`PHONE_SEARCH_MIN_DIGITS`, B59 (an erased customer has `deleted_at` set and is never shown).

## Routes (contract in `packages/shared/src/contract/customers.ts`)

| Method | Path                         | Access                          | Errors                                                            |
| ------ | ---------------------------- | ------------------------------- | ----------------------------------------------------------------- |
| POST   | `/v1/customers/search`       | `signed_in` + `noBusinessCheck` | 400 `validation_failed`, 403 `permission_denied`, 404 `not_found` |
| GET    | `/v1/customers/{customerId}` | `customer.view`                 | 400 `validation_failed`, 403 `permission_denied`, 404 `not_found` |

- `searchCustomers`: body `{ businessId?, q? (2-100), limit, cursor }`; answer
  `{ items: CustomerListItem[], nextCursor, total }`, item `{ id, businessId, name, phone,
  pastJobCount, spentCents }`. Businesses read = the caller's live memberships where they have
  `customer.view` (`platform.my_business_ids_with('customer.view')`), or only `businessId`
  (`assertCan` customer.view: 404 when not a member, 403 without it). With no `businessId`, a
  member without `customer.view` gets an empty list, not an error (same as a tech in `searchJobs`). POST: the text can be a phone or a name
- `q` matches: name or last address contains it (case-insensitive, `%` `_` as text), or it holds
  at least 4 digits and the E.164 phone contains them. Order: newest customer first
  (`created_at desc, id`), cursor `(created_at, id)` with `platform/cursor`
- `spentCents` = sum of `amount_cents` of the customer's live done jobs, per business (never
  added across businesses, ADR 0010). `total` counts customers (not money), every page
- `getCustomer`: `?businessId=` (the record's business, as `eraseCustomer`); answers
  `customerSchema` (`id, businessId, phone, name, pastJobCount, lastAddress`). Erased or other
  business's customer: 404
- Both are added to `customerRoutes` (and `openapi.yaml`) by `test-writer` with the red tests

## Database (new migration, functions only, no table change)

- `customers.search(business uuid, term text, digits text, after_created timestamptz,
  after_id uuid, page_size int) returns jsonb`: security definer, granted to `jovi_api`, run as
  the caller (`asCaller`); checks `customer.view` live per business; answers `{ items, total }`
  for `page_size + 1` rows. Reads by `(business_id, ...)`; at pilot size a business has < 10k
  customers
- `customers.by_id(business uuid, customer uuid) returns jsonb`: needs `customer.view` live,
  answers `{outcome: found, ...customers.answer}` or `{outcome: not_found}` (deleted included)
- `jobs.customer_spent(business uuid, ids uuid[]) returns table (customer_id uuid, spent_cents
  bigint)`: the jobs module's door for the done-amount sums, definer-called only (granted to no
  one), uses `jobs_customer_start`. Customers call it, like `jobs.search_jobs` calls
  `customers.search_ids` (B24)
- pgTAP: `supabase/tests/customer_history.sql`; matrix rows in `business_isolation.sql`

## API (`apps/api/src/modules/customers`)

Repo functions `search` and `byId`, use cases, `mountRoute` handlers. `searchCustomers` uses
`assertCan` (customer.view) on `businessId` when given; `getCustomer` uses `assertCan` (customer.view in that business).

## Phone (`apps/mobile`)

- New feature `src/features/customers`: `CustomersScreen` (title, "N customers", search box,
  rows: name, phone · N jobs, spent on the right; Empty state "No customers yet" / no match) and
  `CustomerScreen` (back, name, phone · last address, "Total spent" card with "N jobs" from
  `searchJobs` totals, job rows: job type, date · tech, status word). Hooks with TanStack Query,
  list logic in plain `.ts` files (tested with vitest), words through `t("customers.*")`
- Routes: `src/app/customers/index.tsx`, `src/app/customers/[customerId].tsx`
- Entry: a "Customers" button on the Jobs tab (`src/app/(tabs)/jobs.tsx` action), shown only when
  `useSignedIn().businesses` gives `customer.view` in some business (display only; the API
  decides). A tech never sees it
- Phone shown with `formatUsPhone`, money with `formatMoney`, dates with `formatDate` in the
  business time zone
- Loading, error (retry) and offline states as the other lists (no customer-specific design for
  them: use the shared list states)

## Who sees what (8.6)

- Customer list and card: `customer.view` only (owner, dispatcher). A tech has none: no button,
  403 on `getCustomer`, empty list on `searchCustomers`
- The tech's own history keeps B24's rule: name and address of their job are shown until 24 h
  after close, then null, and their search cannot find it by those. The job list answers no
  phone. The work view (B15) answers the phone only while the job is active

## Decisions (autopilot, small and reversible)

- Customers list on the phone opens from the Jobs tab (the design shows it under Jobs)
- Newest customer first (stable cursor); the design has no sort control
- Job row pill shows the job status word (Done, Canceled, Open), not "Paid/Owes" (no unpaid
  state exists in V0)

## Out of scope (follow-up rows)

- **"Owes" card, "Owes money" chip, Owes/Paid pills**: no customer debt or partial payment in V0
  (partial payment design is ❌ in `design/workflow/README.md`). Product question for Edan
- **Possible duplicate + Merge** (card banner, list chip, "(duplicate?)" row): one customer per
  phone already; what counts as a duplicate and how merge treats jobs and money is a product
  decision (needs-edan). The web merge modal is B105's area
- **"New job for Tom"** button and Duplicate: B84 (needs B25)
- **Job number** ("J-1851") on rows: B155
- **Job notes** in history (product-spec F8 "notes"): `jobListItemSchema` has no notes; adding
  them changes contract `jobs.ts`, which open PR #196 (B27) changes. Follow-up row after B27
- **Tap a job row to open it**: no owner job detail screen on the phone yet
- **Tech sees contact until 24 h after close in the work view** (8.6 "visible from accept until
  24 h after close"): changes `jobs.work_view` and the tech job screen (`features/tech-job`, open
  PR #200 touches it). Follow-up row; today the work view hides it at close (stricter)
- **Owner changes the 24 h** (8.6 "owner can change"): a business setting, later row
- List filter chips other than All; customers on web (B105)
