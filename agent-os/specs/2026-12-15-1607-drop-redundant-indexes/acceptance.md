# Acceptance: Drop indexes made redundant by B176 (B206)

Each line becomes one test with the same words. Tests are written before code.

## Redundant indexes gone

- [ ] Given the merged schema, when the catalog is read, then `ledger.fix_requests_business` does not exist
- [ ] Given the merged schema, when the catalog is read, then `ledger.fix_requests_answered_entry` does not exist
- [ ] Given the merged schema, when the catalog is read, then `ledger.fix_requests_business_job` and `ledger.fix_requests_answered_entry_all` still exist

## Guard (`schema_rules.sql`)

- [ ] Given the merged schema, when the schema rules run, then no plain non-unique index is a leading prefix of another plain index on the same table
- [ ] Given a temporary table with a plain index on `(a)` and another on `(a, b)`, when the check runs on it, then it names the `(a)` index
- [ ] Given a temporary table with a unique index on `(a)` and a plain one on `(a, b)`, when the check runs on it, then it names nothing

## Nothing else lost

- [ ] Given the drops, when the B176 schema rules run, then every `business_id` and foreign key check still passes
- [ ] Given the drops, when the hot query plans run, then each still reads through its named index

## Permissions

- [ ] No change: no table, policy or grant changes (the migration only drops indexes); no new test, the existing `business_isolation.sql` suite stays green

## Out of scope

- Dropping partial indexes a read relies on (`jobs_business_open`, `job_offers_tech_open`)
- Checking partial twins automatically (a judgment, listed by hand in `shape.md`)
- Dropping or building indexes `concurrently` (pilot-size tables)
- New indexes for reads not yet measured (B180 load test)
