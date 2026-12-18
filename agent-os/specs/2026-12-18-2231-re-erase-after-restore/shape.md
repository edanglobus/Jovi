# Shape: Re-erase after restore (B230)

## Why

B59 erases a customer's personal data in the live database, but backups keep it (issue #189).
Edan decided (2026-12-18, #189): customer personal data stays in backups 90 days at most (B231,
blocked with B182), **and** erased customers are erased again after any restore, so a restore
inside that window does not bring the data back. This item is the second half: a list of erased
customer ids (no personal data) and a re-erase step after every restore, in the runbook and in
the B183 restore test. No hosted infra, no API route, no app screen.

## Database (one new migration, `20261219020000_re_erase_after_restore.sql`)

- **`platform.erased_customers`** (outside the `customers` schema, as the backlog row asks):
  `business_id uuid`, `customer_id uuid`, `erased_at timestamptz`, primary key
  `(business_id, customer_id)`. Ids and a time only, no personal data, so it may sit in every
  backup forever. No foreign key: a restored copy may be older than the customer row, and a
  customer row may be hard deleted later. Signal-like (like `platform.outbox`,
  `dispatch.offer_measures`): no audit trigger, no soft delete, no `id`/`updated_at`, named in
  `audit_log.sql`. RLS on, no policy, no table grant (no one reads it through the API).
  **Append-only**: a trigger refuses update and delete for every role (an erase is never
  undone); never trimmed
- **Backfill** in the same migration: every customer already erased (`phone is null`, with
  `deleted_at` set) gets a row with `erased_at = deleted_at`
- **`platform.remember_erased(business, customer, at)`** definer, granted to no one: inserts the
  row, `on conflict do nothing`. `customers.erase` calls it in the same transaction right after
  its update (replaces the function from `20261215181000_customer_email.sql`, same body plus
  this call), so an erase and its list row commit or fail together
- **`customers.re_erase(business, customer, at)`** definer, granted to no one (door for
  platform): when the row of that business still holds a phone, name, email or last address,
  clears them and sets `deleted_at = coalesce(deleted_at, at)`; then calls
  `jobs.erase_customer_details` and `platform.forget_answers` like `customers.erase`. No
  permission check (no user runs it; only the database owner after a restore) and **no open-job
  refusal**: the erase was already done; a job open in an older copy does not undo the request.
  Answers true when it changed something. A customer row that is not there, or of another
  business, changes nothing
- **`platform.re_erase()`** definer, granted to no one (the database owner runs it in the
  restore runbook): calls `customers.re_erase` for every listed row; answers the number of
  customers erased again. Safe to run any number of times
- Audit: the existing triggers write the re-erase like an erase (personal values `"changed"`,
  no actor). No `audit.columns` change (the list has no audit trigger)

## Restore (scripts and runbook)

The list in a restored copy is as old as the copy. So the runbook takes the **newest** list
first (from the database being replaced if it still answers, else the newest backup), restores,
then loads that list and re-erases:

- `scripts/restore/erased.sh export <file>`: reads `platform.erased_customers` from the source
  (PG* env, read-only session checked like `dump.sh`) into a CSV of ids and times
- `scripts/restore/erased.sh apply <db name> [file]`: adds the CSV rows to the copy's list
  (`on conflict do nothing`), runs `select platform.re_erase()`, prints
  `re-erase: <n> erased again`. Without a file it re-erases from the copy's own list
- `restore.sh` runs `erased.sh apply` at its end (with `$dir/erased_customers.csv` when the
  dump folder has one), so the monthly restore test (B183) always re-erases. The workflow
  file does not change
- `scripts/restore-check.mjs` gets one more check, **erased**: every listed customer in the copy
  has no phone, name, email or last address, and their jobs have address `erased`, null notes
  and cancel reason, empty custom fields. Prints counts and ids only (`ok erased: 3 customers`),
  never a value
- `infra/README.md`: new "Restore runbook" section (any restore: Supabase dashboard or a
  `pg_dump` file): export the newest list, restore into a new project or database,
  `erased.sh apply`, run the check, then switch over. `supabase/AGENTS.md`: one line (a new
  personal column must join both `customers.erase` and `customers.re_erase`)

## Tests

- pgTAP `supabase/tests/customer_re_erase.sql` (local Postgres, `pnpm test:db`); the restored
  copy is simulated by putting personal values back as the owner
- `scripts/restore-check.test.mjs` (erased check, runbook text, no database) and
  `scripts/restore/restore.db.test.mjs` (end to end: dump before an erase, erase on the source,
  export the list, restore the old dump, apply, check). `scripts/restore/seed.sql` gets one
  erased customer
- `business_isolation.sql` (one row per business, A never reads B) and `audit_log.sql` (named
  exception)

## Decisions (derived, small and reversible)

- `platform` schema, not a new one: the list is a cross-cutting safety record; the customers
  module still owns its tables and is reached only through its door `customers.re_erase`
- Re-erase ignores open jobs in the restored copy: Edan's #189 answer says erase them again
  after any restore, with no exception
- The list is never trimmed: ids and times only, and a backup can be restored as long as it is kept

## Sources

- Edan's answer on issue #189 (2026-12-18); backlog rows B230, B231
- `reference/product-spec.md` 8.6 ("delete customer data on request (CCPA)", audit log
  append-only), data retention and backups; `reference/infrastructure.md#backups` layers 5 and 6
- Spec `2026-12-15-0059-customer-erase` (B59, its Out of scope names B230) and
  `2026-12-15-1110-restore-test` (B183); ADR 0011
