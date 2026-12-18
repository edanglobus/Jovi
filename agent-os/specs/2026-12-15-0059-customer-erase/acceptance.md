# Acceptance: Delete customer data on request (B59)

Sources: `reference/product-spec.md` 8.6 ("delete customer data on request (CCPA)", permission
matrix, append-only audit log); `reference/v0-acceptance.md` Security, F1, F5; ADR 0011; the
ledger append-only rule; backlog row B61 (folded in: job address, notes and custom fields are
personal data too, ADR 0011 lists them as personal in `audit.columns`). DB lines are pgTAP in `supabase/tests/customer_erase.sql`, route lines
in `apps/api/src/modules/customers/adapters/http/customers.routes*.test.ts`.

## Erase

- [ ] Given a customer with a phone, name and last address, when the owner erases them, then the row's phone, name and last address are null and the answer has the customer id and an erasedAt time
- [ ] Given an erased customer, when the owner looks up the old phone, then the answer is customer null
- [ ] Given an erased customer, when the owner creates a job with the old phone, then a new customer is saved with a job count of 1 and the erased row stays erased
- [ ] Given an erased customer, when the owner erases them again, then the answer is 200 with the first erasedAt and no new audit row is written
- [ ] Given an erased customer, when any row of `customers.customers` is read with the service role, then no row of that customer holds the old phone, name or address
- [ ] Given a customer with an open job (new, offered, accepted, on_the_way or arrived), when the owner erases them, then the answer is 409 `customer_has_open_job` and nothing changes
- [ ] Given a customer whose jobs are all done or canceled, when the owner erases them, then the erase succeeds
- [ ] Given a customer already soft deleted who still has a phone, when the owner erases them, then phone, name and last address are null and erasedAt is the first deleted_at

## What is kept

- [ ] Given a customer with done jobs and ledger lines, when the owner erases them, then every job row (all but address, notes, custom fields and updated time), job amount and ledger line of those jobs is unchanged and the tech's balance is the same
- [ ] Given a customer with a job count of 3, when the owner erases them, then the job count stays 3
- [ ] Given an erased customer with a done job, when the owner lists or searches jobs, then the job still shows with customerName null
- [ ] Given an erased customer, when searching jobs by the old phone digits or name, then none of their jobs is found through the customer

## Job details (B61)

- [ ] Given an erased customer with done and canceled jobs, when those jobs are read with the service role, then each job's address is `erased`, its notes are null and its custom fields are empty (`{}`)
- [ ] Given an erased customer whose job address was the same as their last address, when the owner searches jobs by that address or by words of the job notes, then none of their jobs is found
- [ ] Given an erased customer with a done job, when the owner lists jobs, then the job shows with address `erased`
- [ ] Given an erase, when the audit log of the customer's jobs is read, then one update row per job names `address`, `notes` and `custom_fields`, all "changed" before and after, and no audit row of those jobs holds the old address or notes
- [ ] Given the API role, when it calls `jobs.erase_customer_details` directly, then it is refused (granted to no one)

## Stored answers (idempotency keys)

- [ ] Given a close and a correct amount of the customer's jobs saved under Idempotency-Keys, and a settlement and another customer's close saved too, when the owner erases the customer, then the two answers of that customer's jobs are null and the other answers are unchanged
- [ ] Given an erased customer whose job close was saved under a key, when the tech sends that key again, then the database answers `reused` with no answer
- [ ] Given a tech who closed a job with an Idempotency-Key, when the owner erases the customer and the tech sends the same close with the same key within 24 hours, then the answer is 409 `idempotency_key_reused` without the old address or notes, and the job stays closed with one ledger move
- [ ] Given the API role, when it calls `jobs.customer_job_ids` or `platform.forget_answers` directly, then it is refused (granted to no one)

## Audit log (ADR 0011)

- [ ] Given an erase, when the audit log is read, then one row for the customer names `phone`, `name`, `last_address` and `deleted_at` among the changed columns, by the owner, at the erase time
- [ ] Given an erase, when that audit row is read, then phone, name and last address are "changed" before and after, never a value, and deleted_at keeps its new value
- [ ] Given an erased customer, when every audit row of that customer is read, then none holds the old phone, name or address
- [ ] Given an erase, when anyone tries to update or delete its audit row, then the database refuses (append-only)

## Errors (route)

- [ ] Given a body without businessId or a customerId that is not a UUID, when the owner calls erase, then the answer is 400 `validation_failed`
- [ ] Given a customer id that does not exist in the business, when the owner calls erase, then the answer is 404 `not_found`

## Permissions

- [ ] Given a new business, when its roles are read, then the owner role has `customer.erase` and the technician role does not
- [ ] Given an existing business from before this change, when its owner role is read, then it has `customer.erase`
- [ ] Given a tech of the business, when they call erase, then the answer is 403 `permission_denied` and the customer is unchanged
- [ ] Given a tech, when they call `customers.erase` in the database directly, then it is refused and the customer is unchanged
- [ ] Given the owner of business B, when they erase a customer of business A, then the answer is 404 `not_found` and A's customer is unchanged
- [ ] Given the API role, when it calls `jobs.customer_has_open_job` directly, then it is refused (granted to no one)
- [ ] Given the permission catalog, when the keys are compared, then `permissionKeys` in `@jovi/shared` and `identity.permissions` both have `customer.erase`

## Out of scope

- Erased values in backups (hourly 7 d, daily 90 d, monthly 7 y) and re-erase after a restore: Edan chose both a 90-day limit for customer data in backups and re-erase after restore (issue #189): B230, B231
- A canceled job's `cancel_reason` (personal in ADR 0011, locked by `jobs.lock_closed_money`): not in the B61 row, backlog row (bookkeeping)
- GPS points of `job_events`: B64
- Customer email, photos (`job-media`) and messages: no such data is stored yet; each feature that adds them must join the erase
- Who besides the owner may erase (partner, dispatcher): V1 roles
- The owner's erase screen in the app: no design yet; the API comes first
- Finding a customer by request details other than the id (the owner looks them up by phone first)
