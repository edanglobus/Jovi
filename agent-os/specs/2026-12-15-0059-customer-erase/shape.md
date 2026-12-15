# Shape: Delete customer data on request (B59)

## Scope

CCPA erase of one customer's personal data in `customers.customers` (product spec 8.6 "delete
customer data on request (CCPA)"; ADR 0011 "the personal values live only in their own tables,
where a deletion request can erase them"). The owner erases a customer by id; phone, name and
last address are gone for good, the row stays so jobs, ledger lines and counts keep working.
B61 is folded in: the customer's jobs lose their address, notes and custom fields too (ADR 0011
marks them personal, and the job list matches its search text on address and notes).

## Route (contract first)

`eraseCustomer` in `packages/shared/src/contract/customers.ts`, exported from
`packages/shared/src/index.ts`. **Not in `customerRoutes` yet** (the drift test refuses a route
the app doesn't serve): `test-writer` adds it, runs `pnpm contract`, stages `openapi.yaml`.

| Field  | Value                                                                                            |
| ------ | ------------------------------------------------------------------------------------------------ |
| Method | `POST /v1/customers/{customerId}/erase` (action, not CRUD: no restore, unlike DELETE)            |
| Access | `customer.erase` (new key, owner role only)                                                      |
| Params | `customerId` UUID                                                                                |
| Body   | `{ businessId }`                                                                                 |
| Answer | 200 `{ customer: { id, businessId, erasedAt } }`                                                 |
| 404    | `not_found`: caller not in the business, no such customer, or another business's                 |
| 409    | `customer_has_open_job`: the customer has a job in new, offered, accepted, on_the_way or arrived |

Not `idempotent` (no money moves): erasing an erased customer answers 200 with the first
`erasedAt` and changes nothing, so a retry is safe without a key.

## Database (one new migration)

- `customers.customers.phone` may be null only when erased: drop `not null`, add
  `check (phone is not null or deleted_at is not null)`. No new column, so `audit.columns` is
  untouched (erased = `deleted_at` set and `phone` null; `erasedAt` = `deleted_at`)
- New key `customer.erase` in `identity.permissions`; backfill every existing owner role (done
  in the spec commit, `20261215020200_customer_erase.sql`, because the contract needs the key).
  New businesses get it already (owner gets every catalog key in `create_business`)
- `customers.erase(business, customer)` definer function, granted to `jovi_api` only: checks
  `platform.can(business, 'customer.erase')`, locks the row (`for update`), refuses with an open
  job through a jobs door `jobs.customer_has_open_job(business, customer)` (granted to no one),
  then sets `phone`, `name`, `last_address` null and `deleted_at = now()` in one update.
  Answers `{outcome: erased|not_found|has_open_job, ...}`
- B61: a jobs door `jobs.erase_customer_details(business, customer)` (definer, granted to no
  one), called by `customers.erase` after the customer update: every job of that customer gets
  `address = 'erased'` (the column is `not null`, 1 to 300 chars), `notes = null`,
  `custom_fields = '{}'` (`not null`). Only done or canceled jobs exist then (open jobs block the
  erase); `lock_closed_money` and `check_status_move` don't fire on these columns. Readers of the
  address (job list, work view, close view, calendar, my schedule) show `erased`; the board shows
  no address
- Stored answers: a money route's saved answer (`platform.idempotency_keys.answer`, kept 24 h)
  holds the job with its address, notes and custom fields. `customers.erase` reads the customer's
  job ids through a jobs door `jobs.customer_job_ids(business, customer)` and passes them, with
  the customer id, to a platform door `platform.forget_answers(business, ids)` (both definer,
  granted to no one). It scrubs, not deletes: every answer of the business that holds any of the
  ids anywhere (any shape: close, correct amount, later routes) is set to null. A null answer
  makes `claim_idempotency_key` answer `reused`, so a replay of the same key gets 409
  `idempotency_key_reused` and runs nothing. Deleting the row would make the replay a new send:
  close would then refuse (the job is done), but a correct amount would run again. The 24 h
  cleanup (B68) deletes the row later
- The existing audit trigger writes the row: action `customers.customers.update`, changed
  columns named, personal values `"changed"`, `deleted_at` value kept (ADR 0011). No extra row
- Kept as is: `job_count`, `jobs.jobs` rows (but address, notes, custom fields) and amounts, `ledger.entries` (append-only, v0
  acceptance "a ledger row cannot be edited or deleted"), the audit log (append-only)

Effects that follow from `deleted_at` with no other change: lookup by the old phone answers
`customer: null`; `customers.search_ids` and `customers.contact_by_id` skip the row, so job
lists show `customerName: null`; a new job with the same phone makes a new customer (the unique
index is `where deleted_at is null`).

## Decisions (autopilot, small and reversible; flagged to Edan in issue #189)

- **Owner only**, new key `customer.erase`: 8.6 checks actions, not roles; the owner holds every
  action, a tech has no customer rights beyond their own active job. Partner/dispatcher is V1
- **Refused while a job is open**: accept and work view answer a non-null contact
  (`jobContactSchema`), the tech on the way needs it, and CCPA lets a business finish the
  service the customer asked for. Close or cancel the job, then erase
- Erase is final: no 30-day restore (the values are gone; restore is for accidental deletes)

## Sources

- `reference/product-spec.md` 8.6 (CCPA line, permission matrix, audit log append-only), 8.4
  data retention (ledger append-only in the DB)
- `reference/v0-acceptance.md`: Security (business A never sees B, matrix tests, audit marker
  "changed"), F5 ("a ledger row cannot be edited or deleted"), F1 (phone is the customer key)
- ADR 0011; `supabase/migrations/20261213211500_customers.sql`; B09 review (PR #44)
- Backlog B61 (B10 review): job address, notes, custom fields. GPS points of `job_events` stay
  out (B64)
