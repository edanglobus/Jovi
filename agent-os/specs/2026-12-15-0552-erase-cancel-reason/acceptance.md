# Acceptance: Erase a customer's cancel reason (B161)

Sources: ADR 0011 (`jobs.jobs.cancel_reason` is personal in `audit.columns`: free text that may
name the customer; "the personal values live only in their own tables, where a deletion request
can erase them"); `reference/product-spec.md` 8.6 ("delete customer data on request (CCPA)",
append-only audit log); `reference/v0-acceptance.md` Security and F5; the B59 spec
`../2026-12-15-0059-customer-erase/` (its Out of scope names this row). All lines are pgTAP in
`supabase/tests/customer_erase_cancel_reason.sql`; no API code changes.

## Erase

- [ ] Given a customer with a canceled job that has a cancel reason, when the owner erases them, then that job's cancel reason is null
- [ ] Given that erase, when the canceled job is read with the service role, then its status, closed at, closed by, tech and money are the same as before
- [ ] Given a customer with a job canceled by the owner (B66) and one closed as customer canceled, when the owner erases them, then both jobs' cancel reasons are null
- [ ] Given another customer of the same business with a canceled job, when the owner erases the first customer, then the other customer's cancel reason is unchanged
- [ ] Given an erased customer's job canceled by the owner, when the owner sends the same cancel again, then the answer is canceled with a null cancel reason and the job is unchanged

## Audit log (ADR 0011)

- [ ] Given an erase, when the audit log of the customer's canceled job is read, then its one erase row names `cancel_reason` with `address`, `notes` and `custom_fields`, all "changed" before and after
- [ ] Given an erased customer, when every audit row of their canceled jobs is read, then none holds the old cancel reason
- [ ] Given an erased customer, when the owner erases them again, then no new audit row of their jobs is written

## Stored answers

- [ ] Given a customer-canceled close saved under an Idempotency-Key, when the owner erases the customer, then that stored answer is null (it held the cancel reason)

## Closed money stays locked

- [ ] Given a canceled job, when the service role sets its cancel reason to another text or to null, then the database refuses
- [ ] Given a canceled job, when the service role sets `jobs.erasing` to on and sets its cancel reason to null, then the database refuses (only the erase door may)
- [ ] Given a done job, when the service role sets `jobs.erasing` to on and changes its closed by or tech, then the database refuses

## Permissions

- [ ] Given the API role, when it calls `jobs.erase_customer_details` directly, then it is refused (granted to no one)
- [ ] Given a tech, when they call `customers.erase` in the database directly, then it is refused and the cancel reason is unchanged
- [ ] Given the owner of business B, when they erase a customer id of business A, then the answer is not found and A's cancel reason is unchanged

## Out of scope

- Erased values in backups: needs Edan, issue #189 (same as B59)
- GPS points of `job_events`: B64
- Any API, contract or app change: readers already allow a null cancel reason (`cancelReason` is nullable in `jobSchema` and the close answer)
- A required cancel reason on canceled jobs: none exists in the DB (only the cancel routes ask for one), so null after erase breaks no rule
