# Acceptance: Re-erase after restore (B230)

Each line becomes one test with the same words. Sources: Edan's answer on issue #189 (re-erase
the erased customer ids after any restore), backlog row B230, `reference/product-spec.md` 8.6
(CCPA erase, append-only audit log) and data retention, `reference/infrastructure.md#backups`
layers 5 and 6, B59 spec. DB lines are pgTAP in `supabase/tests/customer_re_erase.sql`; restore
lines in `scripts/restore-check.test.mjs` and `scripts/restore/restore.db.test.mjs`.

## The list of erased customers

- [ ] Given a customer, when the owner erases them, then `platform.erased_customers` has one row with the business id, the customer id and the erase time, and nothing else
- [ ] Given an erased customer, when the owner erases them again, then the list still has one row for them with the first erase time
- [ ] Given an erase that fails (open job), when the list is read, then it has no row for that customer
- [ ] Given a customer erased before this change, when the migration runs, then the list has a row for them with their deleted_at as the erase time
- [ ] Given the list, when its columns are read, then it has no phone, name, email, address or other personal column
- [ ] Given the list, when anyone (the database owner too) updates or deletes a row, then the database refuses (append-only)

## Re-erase

- [ ] Given a copy restored from before an erase, with the customer's phone, name, email and last address back, when `platform.re_erase()` runs, then they are null again and deleted_at is set
- [ ] Given that copy, when re-erase runs, then the customer's jobs have address `erased`, null notes and cancel reason, empty custom fields and no GPS points on their events
- [ ] Given that copy with a stored answer that holds the customer's job, when re-erase runs, then that answer is null and other answers are unchanged
- [ ] Given that copy where the erased customer still has an open job, when re-erase runs, then the customer and the job details are erased anyway
- [ ] Given that copy, when re-erase runs, then it answers the number of customers erased again, and a second run answers 0 and writes no audit row
- [ ] Given a listed customer whose row is not in the copy, when re-erase runs, then nothing fails and nothing changes
- [ ] Given a re-erase, when the audit log is read, then the customer's row shows phone, name, email and last address "changed" and no audit row holds the old values
- [ ] Given a re-erase, when jobs, job amounts, ledger lines and the job count of the customer are read, then they are unchanged

## Restore (scripts)

- [ ] Given a dump taken before an erase and the newest list exported after it, when the dump is restored and the list applied, then the erased customer holds no personal data and the check passes
- [ ] Given a restore without a newer list, when `restore.sh` ends, then it re-erased from the copy's own list and printed how many
- [ ] Given a copy where a listed customer still has a phone, name, email or last address, or a job with its address, when the check runs, then the erased check fails and names only counts and ids, never a value
- [ ] Given a copy where every listed customer is clean, when the check runs, then it prints one ok line for erased with the count, zero included
- [ ] Given `erased.sh export`, when it reads the source, then its session is read-only and the file holds only business ids, customer ids and times
- [ ] Given the runbook in `infra/README.md`, when it is read, then it says to export the newest list before any restore and to apply it and run the check before switching over

## Permissions

- [ ] Given the API role, when it reads or writes `platform.erased_customers`, then it is refused
- [ ] Given a signed-in owner or tech, when they read `platform.erased_customers`, then they get no row (RLS, no policy, no grant)
- [ ] Given the API role, when it calls `platform.re_erase`, `customers.re_erase` or `platform.remember_erased` directly, then it is refused (granted to no one)
- [ ] Given a list row of business A that names a customer id of business B, when re-erase runs, then B's customer is unchanged
- [ ] Given businesses A and B each with an erased customer, when the isolation test reads the list as A, then no row of B is seen

## Out of scope

- Keeping customer personal data in backups 90 days at most (split or scrub the long-term dumps): B231, blocked with B182
- Reading dumps from the backup bucket and a copy of the list kept outside the database (needs the GCP project, B182); until then the newest list comes from the database being replaced or the newest backup
- Running a real hosted restore; Storage files (photos) restore
- The privacy policy line about backups: the policy text is not in this repo
- Any API route or app screen: no user starts a re-erase
