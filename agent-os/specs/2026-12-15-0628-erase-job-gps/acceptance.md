# Acceptance: Erase GPS points of job events on a deletion request (B64)

Sources: ADR 0011 (the event point is personal; personal values stay erasable);
`reference/product-spec.md` 8.6 (delete customer data on request (CCPA), soft delete with 30-day
restore); `reference/v0-acceptance.md` Security; the B59, B161 and B14 specs (their Out of scope
names B64). All lines are pgTAP in `supabase/tests/customer_erase_gps.sql`; no API code changes.

## Erase

- [ ] Given a customer with a done job whose "On the way" and "Arrived" events have GPS points, when the owner erases them, then every event of that job has a null lat, lng and accuracy
- [ ] Given that erase, when the job's events are read with the service role, then each event's job, statuses, user and time are the same as before and no event was added or removed
- [ ] Given a customer with a done job and a canceled job (the canceled one soft deleted), each with points, when the owner erases them, then the points of both jobs are null
- [ ] Given another customer of the same business with a job that has points, when the owner erases the first customer, then the other customer's points are unchanged
- [ ] Given a tech with points on the erased customer's job and on another customer's job, when the owner erases the first customer, then only the points of the first customer's job are null

## Audit log (ADR 0011)

- [ ] Given an erase, when the audit log of the customer's job events is read, then one update row per event that had a point names `lat`, `lng` and `accuracy_m`, all "changed" before and after, and events with no point get no row
- [ ] Given an erased customer, when every audit row of their job events is read, then none holds a lat, lng or accuracy value
- [ ] Given an erased customer, when the owner erases them again, then no new audit row of their job events is written

## Hard delete stays refused (restore window)

- [ ] Given a job with events, when the service role hard deletes the job, then the database refuses and the job and its events stay
- [ ] Given a soft-deleted job older than 30 days with events, when the service role deletes its events, then the database refuses (append-only)

## Permissions

- [ ] Given the service role or the API role, when it clears a point of `jobs.job_events` directly, then it is refused
- [ ] Given the API role, when it calls `jobs.erase_customer_details` directly, then it is refused (granted to no one)
- [ ] Given a tech, when they call `customers.erase` in the database directly, then it is refused and the points are unchanged
- [ ] Given the owner of business B, when they erase a customer id of business A, then the answer is not found and A's points are unchanged

## Out of scope

- A person's (tech's) own deletion request: no flow erases a person today; `jobs.erase_event_points(person)` keeps waiting for one. Needs Edan (who may ask, what else of a person is erased)
- The job purge after the 30-day restore window: nothing deletes a job today (no delete route, no purge job), and a job with ledger lines can never go (append-only ledger). Which jobs a purge removes, and that it removes their events with them, needs Edan; until then the guard above keeps every event
- Erased points in backups: needs Edan, issue #189 (same as B59)
- Any API, contract or app change: no reader returns the point
