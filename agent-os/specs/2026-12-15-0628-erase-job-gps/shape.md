# Shape: Erase GPS points of job events on a deletion request (B64)

## Scope

B14 writes a `jobs.job_events` row per status change; B87 adds the phone's GPS point (`lat`,
`lng`, `accuracy_m`) on "On the way" and "Arrived". ADR 0011 marks the point personal. The
"Arrived" point is the customer's home, so a customer erase (B59, `customers.erase`) that leaves
it keeps the address it just erased from the job. This item clears every point on the erased
customer's jobs, in the same erase, through the jobs door `jobs.erase_customer_details`.

The row's second half (the job hard delete after its 30-day restore window) has nothing to
handle yet: nothing soft deletes or hard deletes a job today (no delete route, no purge job).
Today a job with events cannot be hard deleted at all (the events' foreign key and their
append-only trigger refuse it), so no event is lost or orphaned. This item pins that guard with
a test and leaves the purge to a later item (Out of scope, needs Edan).

## Database (one new migration, no table change)

- `create or replace jobs.erase_customer_details(business, customer)` from its newest
  definition (`20261215063000_erase_cancel_reason.sql`): same job update, then one update of
  `jobs.job_events` that sets `lat`, `lng`, `accuracy_m` to null on every event of the
  customer's jobs in that business (soft-deleted jobs too) that still has a point
  (`lat is not null`, so a second erase writes nothing). The append-only trigger
  `jobs.refuse_event_change` already allows exactly this change and nothing else. Still definer,
  still granted to no one (re-run the revoke)
- No other change: `customers.erase` already calls the door; no role but the definer can update
  `job_events` (service role and API have select only); the audit trigger on `job_events` writes
  one row per cleared event with the three columns "changed" (ADR 0011, already listed personal)
- `jobs.erase_event_points(person)` stays as is, with no caller (a person's deletion request is
  Out of scope)

No API, contract, module or app change: no reader returns the point today.

## Decisions (autopilot, small)

- **Every point of the customer's jobs, not only "Arrived"**: "On the way" is where the tech was
  on the way to this customer, tied to the customer's job; erasing more personal data is the safe
  side of a CCPA request and no screen or report reads the points. The events themselves
  (status, time, who) stay: they are business history, not personal

## Sources

- ADR 0011 ("the personal values live only in their own tables, where a deletion request can
  erase them"; B14 lists `lat`, `lng`, `accuracy_m` as personal)
- `reference/product-spec.md` 8.6 (delete customer data on request (CCPA); location only at
  status changes; soft delete with 30-day restore); `reference/v0-acceptance.md` Security
- B59 spec `../2026-12-15-0059-customer-erase/` and B161 spec `../2026-12-15-0552-erase-cancel-reason/`
  (their Out of scope names B64); B14 spec `../2026-12-14-0300-job-status/` (Out of scope names
  B64 for erase and hard delete)
- `supabase/migrations/20261214030000_job_status.sql` (`job_events`, `refuse_event_change`),
  `20261215063000_erase_cancel_reason.sql` (newest `erase_customer_details`)
